package org.debatespeak.authify;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(properties = "JWT_SECRET=context-test-secret-at-least-32-bytes-long")
class AuthifyApplicationTests {

	@Test
	void contextLoads() {
	}

}
