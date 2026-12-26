package org.debatespeak.authify.controller;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Set;
import java.util.UUID;
import org.debatespeak.authify.exception.ApiException;
import org.debatespeak.authify.service.AuthService;
import org.debatespeak.authify.service.TranscriptionService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class TranscriptionController {
    private final TranscriptionService speech;
    private final AuthService auth;
    private final byte[] secret;

    public TranscriptionController(TranscriptionService speech, AuthService auth,
            @Value("${app.internal-worker-secret:}") String key) {
        this.speech = speech;
        this.auth = auth;
        this.secret = key.trim().getBytes(StandardCharsets.UTF_8);
    }

    private void requireWorker(String supplied) {
        if (secret.length == 0 || supplied == null ||
                !MessageDigest.isEqual(secret, supplied.getBytes(StandardCharsets.UTF_8))) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "worker_required", "Worker authorization required");
        }
    }

    @GetMapping("/internal/transcription/rooms")
    public ResponseEntity<?> assignments(@RequestHeader(value="X-Internal-Secret", required=false) String key,
            @RequestParam(defaultValue="") Set<UUID> interrupted) {
        requireWorker(key);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(speech.assignments(interrupted));
    }

    @PostMapping("/internal/rooms/{id}/transcript/segments")
    public ResponseEntity<?> ingest(@PathVariable UUID id,
            @RequestHeader(value="X-Internal-Secret", required=false) String key,
            @RequestBody TranscriptionService.Segment segment) {
        requireWorker(key);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(speech.ingest(id, segment));
    }

    @GetMapping("/rooms/{id}/transcript")
    public ResponseEntity<?> transcript(@PathVariable UUID id,
            @RequestHeader(value="Authorization", required=false) String header) {
        var viewer = auth.requireCurrentUser(header);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(speech.read(id, viewer.getId()));
    }
}
