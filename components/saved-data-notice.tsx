"use client";

import { useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { usePlanner } from "@/hooks/use-planner";
import { downloadText } from "@/lib/backup";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

// Shown while part of the saved data could not be read. It stays until the
// user deletes the original, because that text may hold their only copy.
export function SavedDataNotice() {
  const { original, deleteOriginal } = usePlanner();
  const [failed, setFailed] = useState(false);
  if (original === null) return null;

  function download(text: string) {
    try {
      downloadText(text, "fridge-friends-original-data.json");
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  return (
    <section className="storage-notice" aria-label="Saved data problem">
      <p role="alert">
        Some of your saved data could not be loaded, so it is not shown here.
        The original is kept on this device until you delete it.
        {failed && " This browser could not start the download."}
      </p>
      <div className="form-actions">
        <button
          type="button"
          className="clear-list"
          onClick={() => download(original)}
        >
          <Download size={15} />
          Download original data
        </button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button type="button" className="clear-list">
              <Trash2 size={15} />
              Delete original data
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent className="confirm-dialog">
            <AlertDialogHeader>
              <AlertDialogTitle>Delete the original data?</AlertDialogTitle>
              <AlertDialogDescription>
                Anything that could not be loaded will be gone for good unless
                you downloaded it. Your other recipes and lists stay.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction onClick={deleteOriginal}>
                Delete it
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </section>
  );
}
