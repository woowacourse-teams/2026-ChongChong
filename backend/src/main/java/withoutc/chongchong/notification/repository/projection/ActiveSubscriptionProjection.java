package withoutc.chongchong.notification.repository.projection;

public record ActiveSubscriptionProjection(
        Long subscriptionId,
        Long userId
) {
}
