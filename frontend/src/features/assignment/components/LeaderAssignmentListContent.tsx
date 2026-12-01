import { URL_POLICY } from '../../../shared/policy/urlPolicy';
import { CSSProperties } from 'react';
import AssignmentList from './AssignmentList';
import { tokens } from '../../../styles/global';
import Floating from '../../../shared/ui/Floating';
import FloatingMenu from '../../../shared/widgets/floating/FloatingMenu';
import plus from '../../../shared/assets/icons/plus-white.svg';
import EmptyContent from '../../../shared/ui/EmptyContent';
import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import assignmentQueries from '../queries';
import Badge from '../../../shared/ui/Badge';
import useInfiniteScroll from '../../../shared/hooks/useInfiniteScroll';
import type { Assignment, LeaderAssignmentSummary } from '../types';
import InfiniteScrollArea from '../../../shared/widgets/InfiniteScrollArea';

interface Props {
  studyId: number;
}

const sectionStyle = {
  display: 'flex',
  flex: 1,
  flexDirection: 'column',
  paddingBottom: tokens.spacing[20],
} satisfies CSSProperties;

function isLeaderAssignmentSummary(assignment: Assignment): assignment is LeaderAssignmentSummary {
  return 'isComplete' in assignment;
}

export default function LeaderAssignmentListContent({ studyId }: Props) {
  const {
    data: assignments,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useSuspenseInfiniteQuery({
    ...assignmentQueries.list(studyId),
    select: (data) =>
      data.pages.flatMap((page) => page.assignments).filter(isLeaderAssignmentSummary),
  });

  const loadMoreRef = useInfiniteScroll({
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  });

  return (
    <section css={sectionStyle}>
      {assignments.length === 0 ? (
        <EmptyContent message="아직 과제가 없어요" />
      ) : (
        <InfiniteScrollArea callbackRef={loadMoreRef} isFetchingNextPage={isFetchingNextPage}>
          <AssignmentList assignments={assignments} studyId={studyId}>
            {(assignment) => (
              <>
                {assignment.isComplete ? (
                  <Badge variant="brandSolid" size="small">
                    모두 제출
                  </Badge>
                ) : (
                  <Badge variant="brandOutline" size="small">
                    {assignment.completeCount}/{assignment.memberCount} 제출
                  </Badge>
                )}
              </>
            )}
          </AssignmentList>
        </InfiniteScrollArea>
      )}
      <FloatingMenu
        aria-label="과제 메뉴"
        bottom={`calc(${tokens.layout.tabBarHeight} + ${tokens.layout.tabBarBottomInset} + ${tokens.spacing[4]})`}
        trigger={({ bottom, ...props }) => (
          <Floating
            {...props}
            css={{ bottom }}
            aria-label="과제 메뉴 열기"
            icon={<img src={plus} alt="" width={30} height={30} />}
          />
        )}
      >
        <FloatingMenu.LinkItem
          {...URL_POLICY.toCreateAssignment(studyId)}
          icon={<img src={plus} alt="" width={22} height={22} />}
          label="과제 추가하기"
          description="함께 진행할 과제를 추가해요"
        />
      </FloatingMenu>
    </section>
  );
}
