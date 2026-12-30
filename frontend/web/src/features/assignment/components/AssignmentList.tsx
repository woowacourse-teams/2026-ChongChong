import { Link } from 'react-router';
import { URL_POLICY } from '../../../shared/policy/urlPolicy';
import rightArrow from '../../../shared/assets/right-arrow.svg';
import ContentCard from '../../../shared/ui/card/ContentCard';
import List from '../../../shared/ui/List';
import type { Assignment } from '../types';
import type { ReactNode } from 'react';
import { formatDateToString } from '../../../shared/utils/formatDate';
import Badge from '../../../shared/ui/Badge';
import LinkIcon from '../../../shared/assets/link.svg';

interface AssigmentListProps<T extends Assignment> {
  assignments: T[];
  studyId: number;
  children: (assignment: T) => ReactNode;
}

export default function AssigmentList<T extends Assignment>({
  assignments,
  studyId,
  children,
}: AssigmentListProps<T>) {
  return (
    <List>
      {assignments.map((assignment) => (
        <List.Item key={assignment.id}>
          <Link {...URL_POLICY.toAssignment(studyId, assignment.id)}>
            <ContentCard>
              <ContentCard.Badges>
                {children(assignment)}
                <Badge variant="neutralSolid" size="small">
                  {assignment.submissionVisibility === 'ALL_STUDY_MEMBERS' ? '공개' : '미공개'}
                </Badge>
              </ContentCard.Badges>
              <ContentCard.TitleRow>
                <ContentCard.Title>{assignment.title}</ContentCard.Title>

                <ContentCard.Trailing>
                  <img src={rightArrow} alt="" width={20} height={20} />
                </ContentCard.Trailing>
              </ContentCard.TitleRow>

              <ContentCard.Description>{assignment.content}</ContentCard.Description>

              <ContentCard.Footer direction="column">
                <ContentCard.Meta tone="brand">
                  {formatDateToString(assignment.closeAt) + ' 마감'}
                </ContentCard.Meta>
                <ContentCard.Meta icon={<img src={LinkIcon} alt="" width={13} height={13} />}>
                  {assignment.submissionMethod}
                </ContentCard.Meta>
              </ContentCard.Footer>
            </ContentCard>
          </Link>
        </List.Item>
      ))}
    </List>
  );
}
