package org.debatespeak.authify.controller;

import org.debatespeak.authify.dto.FactCheckResponses;
import org.debatespeak.authify.service.AuthService;
import org.debatespeak.authify.service.FactCheckService;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/rooms/{id}/fact-check")
public class FactCheckController {
    private final AuthService auth;
    private final FactCheckService factChecks;

    public FactCheckController(AuthService auth, FactCheckService factChecks) {
        this.auth = auth;
        this.factChecks = factChecks;
    }

    @PostMapping
    public FactCheckResponses.Result run(
            @RequestHeader(value = "Authorization", required = false) String header,
            @PathVariable UUID id
    ) {
        return factChecks.run(auth.requireCurrentUser(header), id);
    }

    @GetMapping
    public FactCheckResponses.Result get(
            @RequestHeader(value = "Authorization", required = false) String header,
            @PathVariable UUID id
    ) {
        return factChecks.get(auth.requireCurrentUser(header), id);
    }
}
