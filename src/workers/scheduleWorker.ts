import { articleRepository } from '../repositories/articleRepository';
import { editorialArtifactsRepository } from '../repositories/editorialArtifactsRepository';
import { articleService } from '../services/articleService';

/**
 * Worker de publicaciones programadas: reclama atómicamente cada programación vencida
 * y ejecuta la publicación del artículo una sola vez aunque existan múltiples instancias.
 */
export async function processDueSchedules(): Promise<{ processed: number }> {
  let processed = 0;

  while (true) {
    const due = await editorialArtifactsRepository.claimNextDueSchedule(new Date());
    if (!due) break;

    try {
      const article = await articleRepository.findById(due.article_id);
      if (!article || article.status !== 'scheduled') {
        await editorialArtifactsRepository.markScheduleExecuted(due.schedule_id);
        continue;
      }

      await articleService.publishArticle(
        article.article_id,
        article.version,
        due.requested_by,
        `schedule-${due.schedule_id}`
      );
      await editorialArtifactsRepository.markScheduleExecuted(due.schedule_id);
      processed += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error desconocido';
      await editorialArtifactsRepository.markScheduleFailed(due.schedule_id, msg);
    }
  }

  return { processed };
}
