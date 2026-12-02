package withoutc.chongchong.global.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.http.apache5.Apache5HttpClient;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3ClientBuilder;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

@Configuration
@EnableConfigurationProperties(S3ClientProperties.class)
public class S3Config {

    private final String region;

    public S3Config(@Value("${aws.region}") String region) {
        this.region = region;
    }

    @Bean
    public S3Presigner s3Presigner() {
        return S3Presigner.builder()
                .region(Region.of(region))
                .credentialsProvider(DefaultCredentialsProvider.builder().build())
                .build();
    }

    @Bean
    public S3Client s3Client(S3ClientProperties properties) {
        S3ClientBuilder builder = S3Client.builder()
                .region(Region.of(region))
                .credentialsProvider(DefaultCredentialsProvider.builder().build());
        return applyTimeouts(builder, properties).build();
    }

    static S3ClientBuilder applyTimeouts(S3ClientBuilder builder, S3ClientProperties properties) {
        return builder
                .httpClientBuilder(Apache5HttpClient.builder()
                        .connectionTimeout(properties.connectionTimeout())
                        .socketTimeout(properties.socketTimeout()))
                .overrideConfiguration(override -> override
                        .apiCallAttemptTimeout(properties.apiCallAttemptTimeout())
                        .apiCallTimeout(properties.apiCallTimeout())
                        .retryStrategy(retry -> retry.maxAttempts(properties.maxAttempts())));
    }
}
