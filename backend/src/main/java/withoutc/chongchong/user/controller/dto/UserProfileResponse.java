package withoutc.chongchong.user.controller.dto;

import withoutc.chongchong.user.entity.User;

public record UserProfileResponse(
        Long userId,
        String name,
        String profileImageUrl
) {

    public static UserProfileResponse from(User user) {
        return from(user.getId(), user.getName(), user.getProfileImageUrl());
    }

    public static UserProfileResponse from(Long userId, String name, String profileImageUrl) {
        return new UserProfileResponse(
                userId,
                name,
                profileImageUrl
        );
    }
}
