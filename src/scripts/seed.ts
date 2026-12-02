import { connectDatabase } from '../config/database';
import { articleRepository } from '../repositories/articleRepository';
import { taxonomyRepository } from '../repositories/taxonomyRepository';
import { articleService } from '../services/articleService';
import { ensureBootstrapAdmin } from '../services/authService';
import { ensureDefaultCategories } from '../services/taxonomyService';
import { userRepository } from '../repositories/userRepository';

async function runSeed() {
  await connectDatabase();
  await ensureBootstrapAdmin();
  await ensureDefaultCategories();

  const categoriesRes = await taxonomyRepository.listCategories(1, 20);
  const bySlug = new Map(categoriesRes.items.map((c) => [c.slug, c.category_id]));
  const existingArticles = await articleRepository.list({ page: 1, per_page: 5 });

  if (existingArticles.total === 0) {
    const admin =
      (process.env.ADMIN_BOOTSTRAP_EMAIL &&
        (await userRepository.findByEmail(process.env.ADMIN_BOOTSTRAP_EMAIL))) ||
      null;

    const author = {
      user_id: admin?.user_id || 'usr_seed',
      name: admin?.name || 'Citlali · Administradora',
    };

    const initialPosts = [
      {
        title: 'Así nació EduControl: una idea para organizar mejor la escuela',
        slug: 'asi-nacio-educontrol',
        excerpt: 'Una bitácora de decisiones, retos y aprendizajes durante el desarrollo.',
        post_type: 'bitacora' as const,
        category_ids: [bySlug.get('proyecto')].filter(Boolean) as string[],
        content: `## Una necesidad que se convirtió en proyecto

EduControl nació al observar tareas cotidianas de organización escolar que podían ser más claras y sencillas. La bitácora recoge las decisiones, pruebas y aprendizajes que dieron forma a la propuesta.

> “Diseñar también es escuchar a las personas que usarán la herramienta.”

En cada iteración buscamos reducir fricción, dar contexto y presentar la información de manera comprensible para docentes, estudiantes y familias.`,
      },
      {
        title: 'Diseñar para que aprender sea sencillo',
        slug: 'disenar-para-que-aprender-sea-sencillo',
        excerpt: 'Decisiones de interfaz y experiencia de usuario enfocadas en claridad.',
        post_type: 'guia' as const,
        category_ids: [bySlug.get('diseno-interfaz')].filter(Boolean) as string[],
        content: `## Claridad visual desde el primer contacto

Cuando una plataforma educativa reduce el ruido visual, las personas pueden concentrarse en lo importante. Elegimos tipografía legible, jerarquía clara y acciones directas en cada pantalla.

- Priorizar contraste y lectura cómoda
- Mantener flujos editoriales simples
- Cuidar el rendimiento con generación estática`,
      },
      {
        title: 'Lo que aprendimos creando EduControl',
        slug: 'lo-que-aprendimos-creando-educontrol',
        excerpt: 'Avances, objetivos y próximos retos del ecosistema EduControl.',
        post_type: 'avance' as const,
        category_ids: [bySlug.get('aprendizajes')].filter(Boolean) as string[],
        content: `## De los primeros bocetos al sistema desacoplado

Separar la gestión editorial, la generación estática y la analítica respetuosa de la privacidad permitió que cada módulo crezca con reglas claras, pruebas independientes y despliegue continuo.`,
      },
    ];

    for (const post of initialPosts) {
      const created = await articleService.createDraft(post, author);
      await articleService.publishArticle(created.article_id, created.version, author.user_id);
    }
    console.log('[Seed] Artículos iniciales creados y publicados.');
  }

  console.log('[Seed] Completado.');
  process.exit(0);
}

runSeed().catch((err) => {
  console.error('[Seed] Error:', err);
  process.exit(1);
});
