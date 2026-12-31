import ConfirmDialog from '../../ui/dialogs/ConfirmDialog';

export function DraftFormRestoreConfirmDialog({
  discard,
  restore,
}: {
  discard: () => void;
  restore: () => void;
}) {
  return (
    <ConfirmDialog
      title="이전에 작성했던 기록이 있어요"
      description="작성 중이던 내용을 이어서 작성할까요? 취소하면 저장된 초안이 삭제돼요."
      onClose={discard}
      closeButton={<ConfirmDialog.CloseButton onClick={discard}>취소</ConfirmDialog.CloseButton>}
      confirmButton={
        <ConfirmDialog.ConfirmButton onClick={restore}>확인</ConfirmDialog.ConfirmButton>
      }
    />
  );
}
