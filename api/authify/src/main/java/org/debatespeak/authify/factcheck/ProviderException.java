package org.debatespeak.authify.factcheck;

/** A search or LLM provider is missing, failed, timed out or answered with something unreadable. */
public class ProviderException extends RuntimeException {
    public ProviderException(String message) {
        super(message);
    }

    public ProviderException(String message, Throwable cause) {
        super(message, cause);
    }
}
