package withoutc.chongchong.global.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import software.amazon.awssdk.services.s3.S3Client;

class S3ClientPropertiesTest {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withUserConfiguration(S3Config.class)
            .withPropertyValues("aws.region=ap-northeast-2");

    @Test
    @DisplayName("설정이 없으면 연결·응답 대기·호출 1회 2초, 전체 5초, 최대 3회를 쓴다")
    void defaults() {
        contextRunner.run(context -> {
            assertThat(context).hasNotFailed();
            assertThat(context).hasSingleBean(S3Client.class);
            assertThat(context.getBean(S3ClientProperties.class)).isEqualTo(new S3ClientProperties(
                    Duration.ofSeconds(2), Duration.ofSeconds(2), Duration.ofSeconds(2), Duration.ofSeconds(5), 3));
        });
    }

    @Test
    @DisplayName("설정 파일 값으로 시간 제한과 시도 횟수를 바꿀 수 있다")
    void bindsConfiguredValues() {
        contextRunner
                .withPropertyValues(
                        "aws.s3.client.connection-timeout=1s",
                        "aws.s3.client.socket-timeout=3s",
                        "aws.s3.client.api-call-attempt-timeout=3s",
                        "aws.s3.client.api-call-timeout=7s",
                        "aws.s3.client.max-attempts=2")
                .run(context -> {
                    S3Client s3Client = context.getBean(S3Client.class);
                    var override = s3Client.serviceClientConfiguration().overrideConfiguration();
                    assertThat(override.apiCallAttemptTimeout()).hasValue(Duration.ofSeconds(3));
                    assertThat(override.apiCallTimeout()).hasValue(Duration.ofSeconds(7));
                    assertThat(override.retryStrategy().orElseThrow().maxAttempts()).isEqualTo(2);
                });
    }

    @Test
    @DisplayName("0 이하의 시간 제한은 거부한다")
    void rejectsNonPositiveDuration() {
        assertThatThrownBy(() -> new S3ClientProperties(
                Duration.ZERO, Duration.ofSeconds(2), Duration.ofSeconds(2), Duration.ofSeconds(5), 3))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("밀리초로 바꾸면 0이 되는 1밀리초 미만의 시간 제한은 거부한다")
    void rejectsDurationBelowOneMillisecond() {
        Duration belowOneMillisecond = Duration.ofNanos(500_000);

        assertThatThrownBy(() -> new S3ClientProperties(
                belowOneMillisecond, belowOneMillisecond, belowOneMillisecond, belowOneMillisecond, 3))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("호출 1회 제한이 전체 제한보다 길면 거부한다")
    void rejectsAttemptTimeoutLongerThanApiCallTimeout() {
        assertThatThrownBy(() -> new S3ClientProperties(
                Duration.ofSeconds(2), Duration.ofSeconds(2), Duration.ofSeconds(6), Duration.ofSeconds(5), 3))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("최대 시도 횟수가 1보다 작으면 거부한다")
    void rejectsMaxAttemptsBelowOne() {
        assertThatThrownBy(() -> new S3ClientProperties(
                Duration.ofSeconds(2), Duration.ofSeconds(2), Duration.ofSeconds(2), Duration.ofSeconds(5), 0))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
