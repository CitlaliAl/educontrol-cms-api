import { FilterQuery } from 'mongoose';
import { CategoryModel, ICategory } from '../models/Category';
import { ITag, TagModel } from '../models/Tag';

export const taxonomyRepository = {
  async countCategories(): Promise<number> {
    return CategoryModel.countDocuments();
  },

  async listCategories(page: number, perPage: number): Promise<{ items: ICategory[]; total: number }> {
    const query: FilterQuery<ICategory> = { active: true };
    const skip = (page - 1) * perPage;
    const [items, total] = await Promise.all([
      CategoryModel.find(query).sort({ name: 1 }).skip(skip).limit(perPage),
      CategoryModel.countDocuments(query),
    ]);
    return { items, total };
  },

  async findCategoryById(categoryId: string): Promise<ICategory | null> {
    return CategoryModel.findOne({ category_id: categoryId });
  },

  async findCategoryBySlug(slug: string): Promise<ICategory | null> {
    return CategoryModel.findOne({ slug: slug.toLowerCase().trim() });
  },

  async findCategoriesByIds(ids: string[]): Promise<ICategory[]> {
    if (!ids.length) return [];
    return CategoryModel.find({ category_id: { $in: ids }, active: true });
  },

  async createCategory(data: {
    category_id: string;
    name: string;
    slug: string;
    description: string;
  }): Promise<ICategory> {
    return CategoryModel.create(data);
  },

  async updateCategory(
    categoryId: string,
    fields: Partial<Pick<ICategory, 'name' | 'slug' | 'description' | 'active'>>
  ): Promise<ICategory | null> {
    return CategoryModel.findOneAndUpdate(
      { category_id: categoryId },
      { $set: fields },
      { new: true }
    );
  },

  async listTags(page: number, perPage: number, q?: string): Promise<{ items: ITag[]; total: number }> {
    const query: FilterQuery<ITag> = {};
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.name = { $regex: escaped, $options: 'i' };
    }
    const skip = (page - 1) * perPage;
    const [items, total] = await Promise.all([
      TagModel.find(query).sort({ name: 1 }).skip(skip).limit(perPage),
      TagModel.countDocuments(query),
    ]);
    return { items, total };
  },

  async findTagBySlug(slug: string): Promise<ITag | null> {
    return TagModel.findOne({ slug: slug.toLowerCase().trim() });
  },

  async findTagsByIds(ids: string[]): Promise<ITag[]> {
    if (!ids.length) return [];
    return TagModel.find({ tag_id: { $in: ids } });
  },

  async createTag(data: { tag_id: string; name: string; slug: string }): Promise<ITag> {
    return TagModel.create(data);
  },
};
