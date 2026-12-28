package org.debatespeak.authify.service;

import java.time.Instant;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** Starts slow outside work as soon as the current transaction is saved, on another thread. */
@Component
class AfterCommit {
    private final TaskScheduler scheduler;

    AfterCommit(TaskScheduler scheduler) {
        this.scheduler = scheduler;
    }

    void run(Runnable job) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() {
                scheduler.schedule(job, Instant.now());
            }
        });
    }
}
