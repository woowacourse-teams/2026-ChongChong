import type { MouseEvent } from 'react';
import { Text } from '../../ui/Typography';
import type { Attachment } from '../../modules/files/types';
import { tokens } from '../../../styles/global';
import type { CSSObject } from '@emotion/react';
import ImageGallery from '../images/ImageGallery';
import { isIOS } from 'react-simplikit';
import { isPWA } from '../../utils/isPWA';
import { shareAttachment } from './shareAttachment';

const rowStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: tokens.spacing[3],
  minWidth: 0,
  padding: `${tokens.spacing[3]} 0`,
  color: tokens.text.primary,
  textDecoration: 'none',
} satisfies CSSObject;

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Number((bytes / 1024).toFixed(1))} KB`;
  return `${Number((bytes / (1024 * 1024)).toFixed(1))} MB`;
}

function FileDetails({ file }: { file: Attachment }) {
  const extension = file.originalFileName.includes('..')
    ? file.originalFileName.split('..').at(-1)?.toUpperCase()
    : undefined;
  const type = extension && extension.length <= 8 ? extension : '파일';

  return (
    <>
      <Text
        variant="inherited"
        css={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: tokens.spacing[1],
        }}
      >
        <Text variant="body" css={{ overflowWrap: 'anywhere' }}>
          {file.originalFileName}
        </Text>
        <Text variant="caption" css={{ color: tokens.text.muted }}>
          {type} {formatFileSize(file.size)}
        </Text>
      </Text>
      {file.downloadUrl ? (
        <Text variant="caption" css={{ color: tokens.text.brand, flexShrink: 0 }}>
          다운로드
        </Text>
      ) : (
        <Text variant="caption" css={{ color: tokens.text.placeholder, flexShrink: 0 }}>
          다운로드 불가
        </Text>
      )}
    </>
  );
}

interface Props {
  attachments: Attachment[];
  onDownloadTrack?: (file: Attachment) => void;
}

export default function AttachmentList({ attachments, onDownloadTrack }: Props) {
  if (!attachments.length) return null;
  const imageAttachments = attachments.filter((file) => file.imageUrl !== null);

  function handleDownload(event: MouseEvent<HTMLAnchorElement>, file: Attachment) {
    const isIOSPWA = isIOS() && isPWA();
    if (isIOSPWA) {
      // IOS PWA 환경에서는 링크를 통한 파일 다운로드 과정이 복잡합니다. (인 앱 미리보기 -> 공유 시트 열기 -> 파일 다운로드)
      // 다운로드 과정을 간소화 하기 위해 IOS PWA 환경에서만 링크 태그의 기능을 사용하지 않고 공유 시트를 열도록 합니다.
      event.preventDefault();
      shareAttachment(file).catch(console.error);
    }
    onDownloadTrack?.(file);
  }

  return (
    <ul aria-label="첨부 파일" css={{ margin: 0, padding: 0, listStyle: 'none' }}>
      {[...attachments]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((file) => (
          <li key={file.fileId} css={{ '& + &': { borderTop: tokens.border.default } }}>
            {file.imageUrl && (
              <div css={{ paddingTop: tokens.spacing[3] }}>
                <ImageGallery attachments={[file]} navigationAttachments={imageAttachments} />
              </div>
            )}
            {file.downloadUrl ? (
              <a
                href={file.downloadUrl}
                onClick={(event) => handleDownload(event, file)}
                css={{
                  ...rowStyle,
                  '&:hover': { opacity: 0.7 },
                  '&:focus-visible': {
                    outline: `2px solid ${tokens.text.brand}`,
                    outlineOffset: 2,
                    borderRadius: tokens.radius.sm,
                  },
                }}
              >
                <FileDetails file={file} />
              </a>
            ) : (
              <div css={rowStyle}>
                <FileDetails file={file} />
              </div>
            )}
          </li>
        ))}
    </ul>
  );
}
