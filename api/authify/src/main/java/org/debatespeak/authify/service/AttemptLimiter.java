package org.debatespeak.authify.service;

import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Counts tries per key in memory. One API process runs, so nothing needs to be shared. */
@Component
public class AttemptLimiter {
    private static final int MAX_KEYS = 10_000;

    private record Count(int tries, Instant until) {}
    private final Map<String, Count> counts = new ConcurrentHashMap<>();

    /** Counts this try. False once the key has used its limit in the current window. */
    public boolean allow(String key, int limit, Duration window, Instant now) {
        if (counts.size() > MAX_KEYS) counts.values().removeIf(count -> !count.until().isAfter(now));
        return counts.compute(key, (k, old) -> old == null || !old.until().isAfter(now)
                ? new Count(1, now.plus(window))
                : new Count(Math.min(old.tries(), limit) + 1, old.until())).tries() <= limit;
    }

    public void clear(String key) {
        counts.remove(key);
    }
}
