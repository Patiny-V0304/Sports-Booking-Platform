package com.sportsplatform.gateway.filter;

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
        String origin = env.getRequiredProperty("FRONTEND_ORIGIN");
        var uri = java.net.URI.create(origin);
        if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null
                || !uri.getPath().isEmpty() || uri.getQuery() != null || uri.getFragment() != null) {
            throw new IllegalStateException("FRONTEND_ORIGIN must be one HTTPS origin without a path");
        }
    }
}
