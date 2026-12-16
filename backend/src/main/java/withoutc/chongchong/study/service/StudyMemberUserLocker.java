package withoutc.chongchong.study.service;

import java.util.List;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import withoutc.chongchong.study.repository.StudyMemberRepository;
import withoutc.chongchong.study.repository.projection.StudyMemberIdentityProjection;
import withoutc.chongchong.user.repository.UserRepository;

// 스터디 멤버의 신원(memberId, userId)을 잠금 없이 읽고, 그 유저 행을 id 오름차순으로 공유 잠금한다.
// 호출한 트랜잭션 안에서 쓴다. 잠근 뒤 멤버를 다시 읽어 신원이 같은 멤버만 남기는 일은 곳마다 순서가 달라 호출부가 한다.
//
// 잠금 순서는 유저 → 스터디 → 원문(공지·과제·제출물)·반복 규칙이다(ADR-0064, docs/comment-implementation.md).
// - 탈퇴·방출은 대상 유저를 쓰기 잠금한 뒤 멤버를 지우므로, 유저를 공유 잠금한 동안 그 멤버는 사라지지 않는다.
// - 가입은 유저 → 스터디 FOR UPDATE 순서로 잠그고, 스터디 삭제는 스터디 FOR UPDATE 뒤 하위 원문·규칙을 지운다.
//   유저를 스터디·원문보다 먼저 잠가야 이 흐름들과 잠금 방향이 같아 교착이 생기지 않는다.
// - 여러 유저를 id 오름차순으로 잠가 겹치는 유저를 잠그는 두 트랜잭션이 서로를 기다리지 않게 한다.
@Component
@RequiredArgsConstructor
public class StudyMemberUserLocker {

    private final StudyMemberRepository studyMemberRepository;
    private final UserRepository userRepository;

    public List<StudyMemberIdentityProjection> lockMemberUsers(Long studyId) {
        return lock(studyId, Stream.empty());
    }

    // 요청자의 유저 행도 같은 순서 안에서 함께 잠근다.
    public List<StudyMemberIdentityProjection> lockMemberUsers(Long studyId, Long requesterUserId) {
        return lock(studyId, Stream.of(requesterUserId));
    }

    private List<StudyMemberIdentityProjection> lock(Long studyId, Stream<Long> extraUserIds) {
        List<StudyMemberIdentityProjection> members = studyMemberRepository.findIdentitiesByStudyId(studyId);
        userRepository.findAllByIdInForShare(Stream.concat(extraUserIds,
                members.stream().map(StudyMemberIdentityProjection::userId)).distinct().sorted().toList());
        return members;
    }
}
