package com.gta6loc.hud;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.net.Uri;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.util.Patterns;
import android.widget.Toast;
import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.SocketTimeoutException;
import java.nio.ByteBuffer;
import java.security.SecureRandom;

/** Started only by a local button. No audio data goes through the exported overlay or WebView. */
public final class HdmiAudioService extends Service {
    private static final String TAG = "HudHdmi";
    private static final int HELLO = 0x48444831, ACK = 0x48444b31, AUDIO = 0x48444131;
    private static final int HEADER = 16, PCM_BYTES = 240 * 2 * 2; // 5 ms, below LAN MTU
    private static volatile String status = "";
    private volatile boolean stopped;
    private volatile DatagramSocket socket;
    private Thread thread;

    static String status() { return status; }

    static InetSocketAddress destination(String url) {
        Uri uri = Uri.parse(url);
        String host = uri.getHost();
        if ("http".equals(uri.getScheme()) && host != null && Patterns.IP_ADDRESS.matcher(host).matches()
                && !host.contains(":") && uri.getUserInfo() == null && uri.getPort() > 0 && uri.getPort() <= 65535) {
            try {
                InetAddress address = InetAddress.getByName(host);
                if (address.isSiteLocalAddress()) return new InetSocketAddress(address, uri.getPort());
            } catch (IOException ignored) {}
        }
        throw new IllegalArgumentException("请填写电脑局域网 IPv4 和端口，例如 http://192.168.1.100:18765/?theme=transparent");
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (thread != null) return START_NOT_STICKY;
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("hdmi", "HDMI 取音", NotificationManager.IMPORTANCE_LOW));
        startForeground(4152, new Notification.Builder(this, "hdmi")
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle("HDMI 音频传输 · 打开字幕 HUD 可停止").setOngoing(true).build());
        InetSocketAddress pc = destination(intent.getStringExtra("url"));
        status = "等待 HDMI";
        thread = new Thread(() -> {
            try {
                Thread.sleep(4500); // allow the TV to return to external input
                transfer(pc);
            } catch (Exception e) {
                if (!stopped) {
                    Log.w(TAG, "Stopped", e);
                    notifyUser("HDMI 取音停止 · " + e.getMessage());
                }
            } finally {
                stopSelf();
            }
        }, "HudHdmi");
        thread.start();
        return START_NOT_STICKY;
    }

    private void notifyUser(String msg) {
        new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(this, msg, Toast.LENGTH_LONG).show());
    }

    private void transfer(InetSocketAddress pc) throws Exception {
        SecureRandom random = new SecureRandom();
        long deadline = SystemClock.elapsedRealtime() + 60000;
        while (!stopped && SystemClock.elapsedRealtime() < deadline) {
            status = "等待电脑接收";
            try (DatagramSocket udp = new DatagramSocket()) {
                socket = udp;
                udp.connect(pc);
                long session = random.nextLong();
                byte[] hello = ByteBuffer.allocate(12).putInt(HELLO).putLong(session).array();
                udp.setSoTimeout(850);
                udp.send(new DatagramPacket(hello, hello.length));
                if (!acknowledged(udp, session)) continue;
                stream(udp, session);
            } catch (IOException e) {
                if (stopped) return;
                Log.i(TAG, "Receiver unavailable: " + e);
                Thread.sleep(750);
            }
            if ("HDMI 传输中".equals(status)) {
                deadline = SystemClock.elapsedRealtime() + 60000;
                if (!stopped) notifyUser("HDMI 已断开，等待电脑重连");
            }
        }
        if (!stopped) notifyUser("未收到电脑响应，请核对 IP、端口和电脑端的电视 HDMI 输入源");
    }

    private boolean acknowledged(DatagramSocket udp, long session) throws IOException {
        byte[] reply = new byte[13];
        DatagramPacket packet = new DatagramPacket(reply, reply.length);
        try {
            udp.receive(packet);
        } catch (SocketTimeoutException timeout) {
            return false;
        }
        ByteBuffer b = ByteBuffer.wrap(reply);
        return packet.getLength() == 12 && b.getInt() == ACK && b.getLong() == session;
    }

    private void stream(DatagramSocket udp, long session) throws Exception {
        AudioDeviceInfo hdmi = null;
        for (AudioDeviceInfo d : getSystemService(AudioManager.class).getDevices(AudioManager.GET_DEVICES_INPUTS)) {
            if (d.getType() == AudioDeviceInfo.TYPE_HDMI) { hdmi = d; break; }
        }
        if (hdmi == null) throw new IllegalStateException("电视未提供 HDMI 输入");
        int channels = AudioFormat.CHANNEL_IN_STEREO;
        int pcm = AudioFormat.ENCODING_PCM_16BIT;
        AudioFormat format = new AudioFormat.Builder().setSampleRate(48000).setEncoding(pcm)
                .setChannelMask(channels).build();
        AudioRecord recorder = new AudioRecord.Builder().setAudioSource(MediaRecorder.AudioSource.DEFAULT)
                .setAudioFormat(format).setBufferSizeInBytes(Math.max(38400,
                        AudioRecord.getMinBufferSize(48000, channels, pcm))).build();
        try {
            if (!recorder.setPreferredDevice(hdmi)) throw new IllegalStateException("无法选择 HDMI");
            recorder.startRecording();
            if (recorder.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING)
                throw new IllegalStateException("请检查录音权限");
            byte[] data = new byte[HEADER + PCM_BYTES];
            ByteBuffer header = ByteBuffer.wrap(data);
            header.putInt(AUDIO).putLong(session);
            DatagramPacket packet = new DatagramPacket(data, data.length);
            int seq = 0, used = 0;
            udp.setSoTimeout(2);
            long lastAck = SystemClock.elapsedRealtime(), lastRead = lastAck;
            while (!stopped) {
                requireHdmi(recorder, hdmi);
                int n = recorder.read(data, HEADER + used, PCM_BYTES - used, AudioRecord.READ_NON_BLOCKING);
                long now = SystemClock.elapsedRealtime();
                if (n < 0 || now - lastRead > 1500) throw new IllegalStateException("HDMI 无数据，请检查信号源");
                if (n == 0) { Thread.sleep(3); continue; }
                lastRead = now;
                used += n;
                if (used < PCM_BYTES) continue;
                requireHdmi(recorder, hdmi);
                if (stopped) break;
                if (seq == 0) {
                    status = "HDMI 传输中";
                    notifyUser("HDMI 取音已开启 · 48 kHz 立体声");
                    Log.i(TAG, "Streaming HDMI id=" + hdmi.getId());
                }
                header.putInt(12, seq++);
                udp.send(packet);
                used = 0;
                if (seq % 80 == 0 && acknowledged(udp, session)) lastAck = now;
                if (now - lastAck > 2500) return;
            }
        } finally {
            recorder.release();
        }
    }

    private void requireHdmi(AudioRecord recorder, AudioDeviceInfo hdmi) {
        AudioDeviceInfo actual = recorder.getRoutedDevice();
        if (actual == null || actual.getType() != AudioDeviceInfo.TYPE_HDMI || actual.getId() != hdmi.getId())
            throw new IllegalStateException("实际输入不是 HDMI，已禁止麦克风回退");
    }

    @Override public void onDestroy() {
        stopped = true;
        DatagramSocket udp = socket;
        if (udp != null) udp.close();
        if (thread != null) thread.interrupt();
        status = "";
        super.onDestroy();
    }
}
