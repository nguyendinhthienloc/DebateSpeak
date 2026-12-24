package org.debatespeak.authify.repository;

import org.debatespeak.authify.entity.PurgeEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface PurgeRepository extends JpaRepository<PurgeEntity, UUID> {}
