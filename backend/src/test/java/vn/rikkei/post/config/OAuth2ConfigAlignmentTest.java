package vn.rikkei.post.config;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.core.io.ClassPathResource;

import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;

class OAuth2ConfigAlignmentTest {

    @Test
    @DisplayName("Cấu hình oauth2.google và oauth2.github trong application.yml phải tách bạch và khớp Client ID Google")
    void oauth2DefaultsAreSeparatedAndAligned() {
        YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
        yaml.setResources(new ClassPathResource("application.yml"));
        Properties props = yaml.getObject();
        assertThat(props).isNotNull();

        String googleClientId = props.getProperty("oauth2.google.client-id", "");
        String githubClientId = props.getProperty("oauth2.github.client-id", "");
        String githubClientSecret = props.getProperty("oauth2.github.client-secret", "");

        assertThat(googleClientId)
                .contains("269560015950-8f10ja2hcr362m1q7jlhu53be7t93vk6.apps.googleusercontent.com");
        assertThat(githubClientId)
                .doesNotContain(".apps.googleusercontent.com");
        assertThat(githubClientSecret)
                .doesNotContain("GOCSPX-");
    }
}
