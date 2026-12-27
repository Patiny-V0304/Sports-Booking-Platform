package com.sportsplatform.identity.security;

import com.sportsplatform.common.security.ProductionKeys;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

@Component
@Profile("prod")
final class ProductionSettings {
    ProductionSettings(Environment env) {
        if (env.getRequiredProperty("app.jwt.secret").equals(env.getProperty("app.development-signing-key"))) {
            throw new IllegalStateException("The development signing key is disabled in production");
        }
        ProductionKeys.validate(env.getRequiredProperty("app.jwt.secret"), env.getRequiredProperty("app.internal-key"));
        if (!env.getProperty("app.session.secure", Boolean.class, false)) {
            throw new IllegalStateException("Production requires secure refresh cookies");
        }
    }
}
