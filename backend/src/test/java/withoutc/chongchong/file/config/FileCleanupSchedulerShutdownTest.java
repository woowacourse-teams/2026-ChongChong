package withoutc.chongchong.file.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.context.support.DefaultLifecycleProcessor;
import org.springframework.context.support.GenericApplicationContext;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

class FileCleanupSchedulerShutdownTest {

    // 운영의 종료 단계 제한 15초를 줄인 값이다.
    private static final Duration SHUTDOWN_PHASE_TIMEOUT = Duration.ofSeconds(2);

    @Test
    @DisplayName("종료 단계 제한 안에 끝나는 배치는 종료가 시작돼도 끊기지 않고 끝난다")
    void waitForRunningBatchWithinShutdownPhase() throws Exception {
        RunningBatch batch = new RunningBatch(Duration.ofMillis(500));
        GenericApplicationContext context = startContext();
        scheduler(context).schedule(batch, Instant.now());
        assertThat(batch.started.await(5, TimeUnit.SECONDS)).isTrue();

        context.close();

        assertThat(batch.completed).isTrue();
        assertThat(batch.interrupted).isFalse();
    }

    @Test
    @DisplayName("종료 단계 제한을 넘는 배치는 제한에서 끊겨 종료 시간이 늘어나지 않는다")
    void interruptBatchOverShutdownPhase() throws Exception {
        RunningBatch batch = new RunningBatch(Duration.ofSeconds(10));
        GenericApplicationContext context = startContext();
        scheduler(context).schedule(batch, Instant.now());
        assertThat(batch.started.await(5, TimeUnit.SECONDS)).isTrue();

        long startedAt = System.nanoTime();
        context.close();
        Duration closeTime = Duration.ofNanos(System.nanoTime() - startedAt);

        assertThat(batch.ended.await(5, TimeUnit.SECONDS)).isTrue();
        assertThat(closeTime).isLessThan(Duration.ofSeconds(5));
        assertThat(batch.interrupted).isTrue();
        assertThat(batch.completed).isFalse();
    }

    private GenericApplicationContext startContext() {
        FileCleanupConfig config = new FileCleanupConfig(
                new FileCleanupProperties(
                        false, true, 100, 20, Duration.ofHours(1), Duration.ofHours(24), Duration.ofMinutes(10), 5),
                Duration.ofMinutes(10));
        GenericApplicationContext context = new GenericApplicationContext();
        context.registerBean("lifecycleProcessor", DefaultLifecycleProcessor.class, () -> {
            DefaultLifecycleProcessor processor = new DefaultLifecycleProcessor();
            processor.setTimeoutPerShutdownPhase(SHUTDOWN_PHASE_TIMEOUT.toMillis());
            return processor;
        });
        context.registerBean("fileCleanupScheduler", ThreadPoolTaskScheduler.class, config::fileCleanupScheduler);
        context.refresh();
        return context;
    }

    private ThreadPoolTaskScheduler scheduler(GenericApplicationContext context) {
        return context.getBean("fileCleanupScheduler", ThreadPoolTaskScheduler.class);
    }

    private static final class RunningBatch implements Runnable {
        private final Duration duration;
        private final CountDownLatch started = new CountDownLatch(1);
        private final CountDownLatch ended = new CountDownLatch(1);
        private volatile boolean completed;
        private volatile boolean interrupted;

        private RunningBatch(Duration duration) {
            this.duration = duration;
        }

        @Override
        public void run() {
            started.countDown();
            try {
                Thread.sleep(duration);
                completed = true;
            } catch (InterruptedException exception) {
                interrupted = true;
                Thread.currentThread().interrupt();
            } finally {
                ended.countDown();
            }
        }
    }
}
