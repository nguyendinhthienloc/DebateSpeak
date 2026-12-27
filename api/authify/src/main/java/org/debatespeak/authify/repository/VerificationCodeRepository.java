package org.debatespeak.authify.repository;

import org.debatespeak.authify.entity.VerificationCodeEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface VerificationCodeRepository extends JpaRepository<VerificationCodeEntity, UUID> {
    void deleteByEmail(String email);
    // Locked, so guesses sent at the same moment are counted one by one.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<VerificationCodeEntity> findFirstByEmailAndPurposeAndConsumedAtIsNullAndExpiresAtAfterOrderByExpiresAtDesc(
            String email, String purpose, Instant now
    );

    @Modifying
    @Query("update VerificationCodeEntity c set c.consumedAt=:now where c.email=:email and c.purpose=:purpose and c.consumedAt is null")
    void consumeAll(@Param("email") String email, @Param("purpose") String purpose, @Param("now") Instant now);
}