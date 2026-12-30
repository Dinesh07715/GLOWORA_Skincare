import mongoose, { Schema, type SchemaDefinition } from 'mongoose';
mongoose.set('strictQuery', true);
mongoose.set('sanitizeFilter', false);
export const ref = (name: string, extra: object = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
/** Whole paise. */
export const paise = (extra: object = {}) => ({ type: Number, default: 0, min: 0, validate: { validator: Number.isInteger, message: 'Money must be whole paise' }, ...extra });
export const seo = { title: String, description: String, keywords: String, ogImage: String, noindex: { type: Boolean, default: false } };
export const image = new Schema({ url: { type: String, required: true }, alt: { type: String, default: '' }, width: Number, height: Number }, { _id: true });
export const opts = { timestamps: true, minimize: false, autoIndex: false } as const;
export const mk = <T extends SchemaDefinition>(d: T) => new Schema(d as any, opts);
export const address = { name: String, phone: String, line1: String, line2: String, landmark: String, city: String, state: String, pincode: String, type: { type: String, default: 'home' } };
