package org.debatespeak.authify;

import org.debatespeak.authify.dto.LoginRequest;
import org.debatespeak.authify.dto.RegisterRequest;
import org.debatespeak.authify.dto.ResetPasswordRequest;
import org.debatespeak.authify.entity.UserEntity;
import org.debatespeak.authify.entity.VerificationCodeEntity;
import org.debatespeak.authify.repository.*;
import org.debatespeak.authify.service.*;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class AuthServicePasswordTests {
    @Test
    void registrationAndLoginAcceptPasswordOverBcryptByteLimit() throws Exception {
        var users = mock(UserRepository.class);
        var sessions = mock(AuthSessionRepository.class);
        var codes = mock(VerificationCodeRepository.class);
        var suspensions = mock(AccountSuspensionRepository.class);
        var encoder = new BCryptPasswordEncoder();
        var jwt = mock(JwtService.class);
        var email = mock(EmailService.class);
        var privacy = mock(DebatePrivacy.class);
        var service = new AuthService(users, sessions, codes, suspensions, encoder, jwt, email, privacy, new AttemptLimiter());

        String address = "long-password@example.test";
        String password = "ễ".repeat(40);
        when(users.existsByEmail(address)).thenReturn(false);
        when(jwt.generateToken(any(UserEntity.class))).thenReturn("access-token");
        service.register(new RegisterRequest(address, password, "Learner", "B1"));
        UserEntity registered = captorSavedUser(users);
        assertThat(registered).isNotNull();
        assertThat(encoder.matches(prehash(password), registered.getPasswordHash())).isTrue();

        when(users.findLockedByEmailAndDeletedAtIsNull(address)).thenReturn(Optional.of(registered));
        assertThat(service.login(new LoginRequest(address, password), "test-agent").body().accessToken())
                .isEqualTo("access-token");
    }

    @Test
    void successfulLegacyBcryptLoginUpgradesTheHash() throws Exception {
        var users = mock(UserRepository.class);
        var encoder = new BCryptPasswordEncoder();
        var service = new AuthService(
                users,
                mock(AuthSessionRepository.class),
                mock(VerificationCodeRepository.class),
                mock(AccountSuspensionRepository.class),
                encoder,
                mock(JwtService.class),
                mock(EmailService.class),
                mock(DebatePrivacy.class),
                new AttemptLimiter()
        );
        String address = "legacy-password@example.test";
        String password = "LegacyPassword123";
        UserEntity user = learner(address, encoder.encode(password));
        when(users.findLockedByEmailAndDeletedAtIsNull(address)).thenReturn(Optional.of(user));
        when(users.save(any(UserEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

        service.login(new LoginRequest(address, password), "test-agent");

        assertThat(encoder.matches(prehash(password), user.getPasswordHash())).isTrue();
        verify(users).save(user);
    }

    @Test
    void passwordResetAcceptsPasswordOverBcryptByteLimit() throws Exception {
        var users = mock(UserRepository.class);
        var sessions = mock(AuthSessionRepository.class);
        var codes = mock(VerificationCodeRepository.class);
        var encoder = new BCryptPasswordEncoder();
        var service = new AuthService(
                users,
                sessions,
                codes,
                mock(AccountSuspensionRepository.class),
                encoder,
                mock(JwtService.class),
                mock(EmailService.class),
                mock(DebatePrivacy.class),
                new AttemptLimiter()
        );
        String address = "reset-password@example.test";
        String password = "ễ".repeat(40);
        UserEntity user = learner(address, encoder.encode("LegacyPassword123"));
        VerificationCodeEntity code = new VerificationCodeEntity();
        code.setEmail(address);
        code.setPurpose("RESET");
        code.setCodeHash(encoder.encode("123456"));

        when(users.findLockedByEmailAndDeletedAtIsNull(address)).thenReturn(Optional.of(user));
        when(codes.findFirstByEmailAndPurposeAndConsumedAtIsNullAndExpiresAtAfterOrderByExpiresAtDesc(
                eq(address), eq("RESET"), any(Instant.class))).thenReturn(Optional.of(code));
        when(sessions.findByUserIdAndRevokedFalse(user.getId())).thenReturn(java.util.List.of());

        service.resetPassword(new ResetPasswordRequest(address, "123456", password));

        assertThat(encoder.matches(prehash(password), user.getPasswordHash())).isTrue();
    }

    private static UserEntity captorSavedUser(UserRepository users) {
        var captor = org.mockito.ArgumentCaptor.forClass(UserEntity.class);
        verify(users).saveAndFlush(captor.capture());
        return captor.getValue();
    }

    private static UserEntity learner(String email, String passwordHash) {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail(email);
        user.setPasswordHash(passwordHash);
        user.setDisplayName("Learner");
        user.setCefrLevel("B1");
        user.setRole("LEARNER");
        user.setEmailVerified(true);
        return user;
    }

    private static String prehash(String password) throws Exception {
        byte[] hash = MessageDigest.getInstance("SHA-256").digest(password.getBytes(StandardCharsets.UTF_8));
        return Base64.getEncoder().encodeToString(hash);
    }
}
