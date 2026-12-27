package org.debatespeak.authify.repository;

import org.debatespeak.authify.entity.UserEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<UserEntity, UUID> {
    java.util.List<UserEntity> findByDeletedAtBefore(java.time.Instant at);
    Optional<UserEntity> findByEmailAndDeletedAtIsNull(String email);
    @Lock(LockModeType.PESSIMISTIC_WRITE) Optional<UserEntity> findLockedById(UUID id);
    @Lock(LockModeType.PESSIMISTIC_WRITE) Optional<UserEntity> findLockedByEmailAndDeletedAtIsNull(String email);
    boolean existsByEmail(String email);
}