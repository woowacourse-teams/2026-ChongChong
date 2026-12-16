package withoutc.chongchong.study.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import withoutc.chongchong.study.repository.StudyMemberRepository;
import withoutc.chongchong.study.repository.projection.StudyMemberIdentityProjection;
import withoutc.chongchong.user.repository.UserRepository;

@ExtendWith(MockitoExtension.class)
class StudyMemberUserLockerTest {

    private static final Long STUDY_ID = 10L;

    @Mock
    private StudyMemberRepository studyMemberRepository;

    @Mock
    private UserRepository userRepository;

    private StudyMemberUserLocker locker;

    @BeforeEach
    void setUp() {
        locker = new StudyMemberUserLocker(studyMemberRepository, userRepository);
    }

    @Test
    @DisplayName("멤버 신원을 읽은 뒤 멤버의 유저를 id 오름차순으로 공유 잠금하고 읽은 신원을 돌려준다")
    void lockMemberUsersInIdOrder() {
        List<StudyMemberIdentityProjection> members = List.of(
                new StudyMemberIdentityProjection(21L, 3L),
                new StudyMemberIdentityProjection(22L, 1L));
        when(studyMemberRepository.findIdentitiesByStudyId(STUDY_ID)).thenReturn(members);

        List<StudyMemberIdentityProjection> locked = locker.lockMemberUsers(STUDY_ID);

        assertThat(locked).isEqualTo(members);
        InOrder order = inOrder(studyMemberRepository, userRepository);
        order.verify(studyMemberRepository).findIdentitiesByStudyId(STUDY_ID);
        order.verify(userRepository).findAllByIdInForShare(List.of(1L, 3L));
    }

    @Test
    @DisplayName("요청자의 유저도 멤버의 유저와 함께 id 오름차순으로 잠근다")
    void lockRequesterWithMemberUsers() {
        when(studyMemberRepository.findIdentitiesByStudyId(STUDY_ID)).thenReturn(List.of(
                new StudyMemberIdentityProjection(21L, 5L),
                new StudyMemberIdentityProjection(22L, 3L)));

        locker.lockMemberUsers(STUDY_ID, 4L);

        verify(userRepository).findAllByIdInForShare(List.of(3L, 4L, 5L));
    }

    @Test
    @DisplayName("요청자가 멤버이면 요청자의 유저를 한 번만 잠근다")
    void lockRequesterOnceWhenRequesterIsMember() {
        when(studyMemberRepository.findIdentitiesByStudyId(STUDY_ID)).thenReturn(List.of(
                new StudyMemberIdentityProjection(21L, 5L),
                new StudyMemberIdentityProjection(22L, 3L)));

        locker.lockMemberUsers(STUDY_ID, 3L);

        verify(userRepository).findAllByIdInForShare(List.of(3L, 5L));
    }
}
