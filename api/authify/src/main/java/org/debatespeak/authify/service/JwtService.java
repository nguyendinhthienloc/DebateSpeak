package org.debatespeak.authify.service;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.debatespeak.authify.entity.UserEntity;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

@Service
public class JwtService {

    private final SecretKey key;
    private final long expirationSeconds;

    public JwtService(
            @Value("${JWT_SECRET:${APP_JWT_SECRET:}}") String secret,
            @Value("${ACCESS_TOKEN_EXPIRE_SECONDS:900}") long expirationSeconds
    ) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32)
            throw new IllegalStateException("Set JWT_SECRET (or APP_JWT_SECRET) to a random value of at least 32 characters");
        this.key = Keys.hmacShaKeyFor(bytes);
        this.expirationSeconds = expirationSeconds;
    }

    public String generateToken(UserEntity user) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(user.getId().toString())
                .claim("email", user.getEmail())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(expirationSeconds)))
                .signWith(key)
                .compact();
    }

    public UUID extractUserId(String token) {
        try {
            String subject = Jwts.parser()
                    .verifyWith(key)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload()
                    .getSubject();
            return UUID.fromString(subject);
        } catch (Exception e) {
            return null;
        }
    }

    /** When a valid token was issued, in whole seconds. */
    public Instant extractIssuedAt(String token) {
        return Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload().getIssuedAt().toInstant();
    }

    public long getExpirationSeconds() {
        return expirationSeconds;
    }

    public String deriveRefreshSecret(UUID familyId, String previousSecret, Instant rotatedAt) {
        try {
            javax.crypto.Mac mac = javax.crypto.Mac.getInstance("HmacSHA256");
            mac.init(key);
            String value = "refresh-v1:" + familyId + ":" + rotatedAt.toEpochMilli() + ":" + previousSecret;
            return Base64.getUrlEncoder().withoutPadding()
                    .encodeToString(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.GeneralSecurityException exception) {
            throw new IllegalStateException("Could not rotate refresh token", exception);
        }
    }
}