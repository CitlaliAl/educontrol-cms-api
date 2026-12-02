import { articleRepository } from '../repositories/articleRepository';
import { taxonomyRepository } from '../repositories/taxonomyRepository';
import { generateId } from '../utils/crypto';
import { Errors } from '../utils/errors';
import { toSlug } from '../utils/slug';

export async function ensureDefaultCategories(): Promise<void> {
  const count = await taxonomyRepository.countCategories();
  if (count > 0) return;

  const defaults = [
    {
      name: 'Proyecto',
      slug: 'proyecto',
      description: 'Bitácora, decisiones y evolución de la plataforma EduControl.',
    },
    {
      name: 'Diseño e interfaz',
      slug: 'diseno-interfaz',
      description: 'Experiencia de usuario, accesibilidad y decisiones visuales.',
    },
    {
      name: 'Aprendizajes',
      slug: 'aprendizajes',
      description: 'Reflexiones, prototipos y aprendizajes del equipo.',
    },
  ];

  for (const item of defaults) {
    await taxonomyRepository.createCategory({
      category_id: generateId('cat'),
      ...item,
    });
  }
}

export const taxonomyService = {
  async listCategories(page = 1, perPage = 50, includeEmpty = true) {
    await ensureDefaultCategories();
    const [{ items, total }, counts] = await Promise.all([
      taxonomyRepository.listCategories(page, Math.min(perPage, 100)),
      articleRepository.countPublishedByCategory(),
    ]);

    const mapped = items
      .map((cat) => ({
        category_id: cat.category_id,
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        article_count: counts.get(cat.category_id) ?? 0,
      }))
      .filter((item) => includeEmpty || item.article_count > 0);

    return { items: mapped, total };
  },

  async createCategory(input: { name: string; slug?: string; description?: string }) {
    const name = input.name.trim();
    if (!name) throw Errors.unprocessable('El nombre de la categoría es obligatorio');

    const slug = toSlug(input.slug?.trim() || name);
    if (!slug) throw Errors.unprocessable('Slug inválido para la categoría');

    const existing = await taxonomyRepository.findCategoryBySlug(slug);
    if (existing) throw Errors.conflict('Ya existe una categoría con ese slug');

    const created = await taxonomyRepository.createCategory({
      category_id: generateId('cat'),
      name,
      slug,
      description: (input.description || '').trim(),
    });

    return {
      category_id: created.category_id,
      name: created.name,
      slug: created.slug,
      description: created.description,
    };
  },

  async updateCategory(
    categoryId: string,
    input: { name?: string; slug?: string; description?: string }
  ) {
    const current = await taxonomyRepository.findCategoryById(categoryId);
    if (!current) throw Errors.notFound('Categoría no encontrada');

    const fields: { name?: string; slug?: string; description?: string } = {};
    if (input.name !== undefined) {
      const trimmed = input.name.trim();
      if (!trimmed) throw Errors.unprocessable('El nombre no puede estar vacío');
      fields.name = trimmed;
    }
    if (input.slug !== undefined) {
      const nextSlug = toSlug(input.slug);
      if (!nextSlug) throw Errors.unprocessable('Slug inválido');
      const existing = await taxonomyRepository.findCategoryBySlug(nextSlug);
      if (existing && existing.category_id !== categoryId) {
        throw Errors.conflict('Ya existe otra categoría con ese slug');
      }
      fields.slug = nextSlug;
    }
    if (input.description !== undefined) {
      fields.description = input.description.trim();
    }

    const updated = await taxonomyRepository.updateCategory(categoryId, fields);
    if (!updated) throw Errors.notFound('Categoría no encontrada');
    return {
      category_id: updated.category_id,
      name: updated.name,
      slug: updated.slug,
      description: updated.description,
    };
  },

  async deactivateCategory(categoryId: string) {
    const updated = await taxonomyRepository.updateCategory(categoryId, { active: false });
    if (!updated) throw Errors.notFound('Categoría no encontrada');
    return { category_id: updated.category_id, active: false };
  },

  async listTags(page = 1, perPage = 50, q?: string) {
    const { items, total } = await taxonomyRepository.listTags(page, Math.min(perPage, 100), q);
    return {
      items: items.map((t) => ({ tag_id: t.tag_id, name: t.name, slug: t.slug })),
      total,
    };
  },

  async createTag(input: { name: string; slug?: string }) {
    const name = input.name.trim();
    if (!name) throw Errors.unprocessable('El nombre de la etiqueta es obligatorio');

    const slug = toSlug(input.slug?.trim() || name);
    if (!slug) throw Errors.unprocessable('Slug inválido para la etiqueta');

    const existing = await taxonomyRepository.findTagBySlug(slug);
    if (existing) throw Errors.conflict('Ya existe una etiqueta con ese slug');

    const created = await taxonomyRepository.createTag({
      tag_id: generateId('tag'),
      name,
      slug,
    });

    return { tag_id: created.tag_id, name: created.name, slug: created.slug };
  },
};
