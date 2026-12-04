import type { AnalysisStep } from '../engine/step';
import { MessageError, msg } from '../model/message';
import { openWithPdfjs, PASSWORD_INCORRECT } from '../pdf/pdfjsLoader';

export const openDocumentStep: AnalysisStep = {
  id: 'open',
  label: msg('steps.open'),
  weight: 10,
  async run(ctx, progress) {
    const task = openWithPdfjs(ctx.bytes);
    let cancelled = false;

    task.onPassword = (update: (password: string) => void, reason: number) => {
      ctx.passwordProtected = true;
      progress.report(msg('progress.passwordWait'), null);
      void ctx.requestPassword(reason === PASSWORD_INCORRECT).then((password) => {
        if (password === null) {
          cancelled = true;
          void task.destroy();
        } else {
          progress.report(msg('progress.decrypting'), null);
          update(password);
        }
      });
    };
    task.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
      if (total > 0) progress.report(msg('progress.interpreting'), loaded / total);
    };

    try {
      ctx.pdfjs = await task.promise;
    } catch (error) {
      if (cancelled) {
        throw new MessageError(msg('errors.passwordNotProvided'), { cause: error });
      }
      throw error;
    }
  },
};
