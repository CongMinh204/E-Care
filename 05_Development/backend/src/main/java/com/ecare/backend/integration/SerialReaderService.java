package com.ecare.backend.integration;

import com.ecare.backend.service.WatchIngestionService;
import com.fazecast.jSerialComm.SerialPort;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.ecare.backend.dto.live.LiveVitals;

/** Reads serial input; ingestion binds it to the assigned patient and persists alerts. */
@Component
public class SerialReaderService {
    private static final Logger log = LoggerFactory.getLogger(SerialReaderService.class);

    // Off by default so the back end starts on machines without the watch board; set ECARE_SERIAL_ENABLED=true to read it.
    @Value("${ecare.serial.enabled:${ECARE_SERIAL_ENABLED:false}}") private boolean enabled;
    @Value("${ecare.serial.port:${ECARE_SERIAL_PORT:COM6}}") private String portName;
    @Value("${ecare.serial.baud:115200}") private int baud;

    private final WatchIngestionService ingestion;
    private volatile boolean running = true;
    private volatile SerialPort port;

    public SerialReaderService(WatchIngestionService ingestion) { this.ingestion = ingestion; }

    @PostConstruct
    void start() {
        if (!enabled) return;
        Thread t = new Thread(() -> loop(), "serial-reader");
        t.setDaemon(true);
        t.start();
    }

    @PreDestroy
    void stop() {
        running = false;
        if (port != null) port.closePort();
    }

    private void loop() {
        while (running) {
            port = SerialPort.getCommPort(portName);
            port.setComPortParameters(baud, 8, SerialPort.ONE_STOP_BIT, SerialPort.NO_PARITY);
            port.setComPortTimeouts(SerialPort.TIMEOUT_READ_SEMI_BLOCKING, 0, 0);
            if (!port.openPort()) {
                log.warn("Cannot open {} (used by another program?). Retrying in 3 s", portName);
                sleep(3000);
                continue;
            }
            log.info("Opened {} @ {}", portName, baud);
            try (BufferedReader r = new BufferedReader(
                    new InputStreamReader(port.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while (running && (line = r.readLine()) != null) handle(line.trim());
            } catch (Exception e) {
                log.warn("Serial connection lost: {}", e.getMessage());
            } finally {
                port.closePort();
            }
            sleep(2000);
        }
    }

    // Number value of a key, for example "bpm":72 -> 72
    private static double num(String line, String key) {
        Matcher m = Pattern.compile("\"" + key + "\":(-?[0-9.]+)").matcher(line);
        return m.find() ? Double.parseDouble(m.group(1)) : 0;
    }

    private static String str(String line, String key) {
        Matcher m = Pattern.compile("\"" + key + "\":\"([^\"]*)\"").matcher(line);
        return m.find() ? m.group(1) : "";
    }

    private void handle(String line) {
        if (!line.startsWith("{")) return;           // skip the board's plain-text log lines
        try {
            String type = str(line, "type");
            if ("data".equals(type)) {
                ingestion.onData(new LiveVitals(
                        num(line, "g"), num(line, "max"),
                        (int) num(line, "bpm"), (int) num(line, "spo2"),
                        num(line, "finger") != 0, num(line, "help") != 0,
                        num(line, "sos") != 0, num(line, "fall") != 0,
                        num(line, "vitalsAbnormal") != 0, (long) num(line, "abnormalSec"),
                        System.currentTimeMillis()));
            } else if ("event".equals(type)) {
                ingestion.onEvent(str(line, "event"));
            }
        } catch (NumberFormatException e) {
            log.debug("Invalid numeric value in serial input");
        } catch (RuntimeException e) {
            log.warn("Watch input could not be saved ({}); no RAM alert fallback is used", e.getClass().getSimpleName());
        }
    }

    private void sleep(long ms) { try { Thread.sleep(ms); } catch (InterruptedException ignored) {} }
}
