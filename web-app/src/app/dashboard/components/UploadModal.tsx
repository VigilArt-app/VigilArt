"use client";

import { useEffect } from "react";
import { Button } from "../../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../../components/ui/dialog";
import { toast } from "sonner";
import { useFileUpload } from "./upload/useFileUpload";
import { FileDropzone } from "@/src/components/upload/FileDropzone";
import { FileList } from "./upload/FileList";
import { useTranslation } from "react-i18next";

const UPLOAD_INPUT_ID = "upload-modal-file-input";

interface UploadModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUploadComplete?: () => void;
}

export function UploadModal({ open, onOpenChange, onUploadComplete }: UploadModalProps) {
  const {
    uploadedFiles,
    isUploading,
    uploadResult,
    addFiles,
    removeFile,
    updateDescription,
    uploadFiles,
    setUploadResult,
    clearFiles,
  } = useFileUpload({ onUploadComplete });
  const { t } = useTranslation();

  useEffect(() => {
    if (!open && uploadResult) {
      const { uploadedCount, failedCount, uploadedNames } = uploadResult;

      if (failedCount === 0) {
        const namesDisplay =
          uploadedNames.length <= 3
            ? uploadedNames.map((name) => `'${name}'`).join(", ")
            : `${uploadedNames.length} ${t("dashboard_page.upload.artworks")}`;

        toast.success(
          `${namesDisplay} ${uploadedNames.length > 1 ? t("dashboard_page.upload.have") : t("dashboard_page.upload.has")} ${t("dashboard_page.upload.been_uploaded")} ${uploadedNames.length > 1 ? t("dashboard_page.upload.them") : t("dashboard_page.upload.it")} ${t("dashboard_page.upload.in_your_gallery")}`,
          { duration: 5000 }
        );
      } else if (uploadedCount > 0) {
        toast.warning(`${t("dashboard_page.upload.uploaded")} ${uploadedCount}, ${t("dashboard_page.upload.failed")} ${failedCount}`, {
          duration: 5000,
        });
      }

      setUploadResult(null);
    }
  }, [open, uploadResult, setUploadResult]);

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      clearFiles();
    }
    onOpenChange(newOpen);
  };

  const handleUpload = async () => {
    const success = await uploadFiles();
    if (success) {
      handleOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-2xl"
        // Start on the drop zone, the reason the dialog was opened, rather
        // than letting focus pass "Cancel" and "Close" first (accessibility
        // audit, 09/12, point 7).
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          document.getElementById(UPLOAD_INPUT_ID)?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("dashboard_page.upload.upload_picture")}</DialogTitle>
          <DialogDescription>
            {t("dashboard_page.upload.drag_and_drop")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <FileDropzone onFilesAdded={addFiles} inputId={UPLOAD_INPUT_ID} />

          <FileList
            files={uploadedFiles}
            onRemove={removeFile}
            onDescriptionChange={updateDescription}
          />

          <div className="flex flex-wrap gap-3 justify-end pt-4 border-t">
            <Button
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={isUploading}
            >
              {t("dashboard_page.upload.cancel")}
            </Button>
            <Button
              onClick={handleUpload}
              disabled={uploadedFiles.length === 0 || isUploading}
            >
              {isUploading ? t("dashboard_page.upload.uploading") : t("dashboard_page.upload.uploaded_files")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
