import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../shared/types";
import { IUser } from "../../user/models";

export enum MediaLocation {
  CLOUDINARY = "cloudinary",
}

export type IMedia = HydratedDocument<
  {
    user: Types.ObjectId | IUser;
    original_name: string;
    filename: string;
    mime_type: string;
    extension: string;
    size: number;
    url: string;
    external_key: string;
    location: MediaLocation;
    is_public: boolean;
    metadata?: Record<string, unknown>;
  } & ITimestamps
>;

export interface IMediaModel extends Model<IMedia> {}

const MediaSchema = new Schema<IMedia>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    original_name: {
      type: String,
      required: true,
    },
    filename: {
      type: String,
      required: true,
      index: true,
    },
    mime_type: {
      type: String,
      required: true,
      index: true,
    },
    extension: {
      type: String,
      required: true,
    },
    size: {
      type: Number,
      required: true,
      min: 0,
    },
    url: {
      type: String,
      required: true,
    },
    external_key: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    location: {
      type: String,
      enum: Object.values(MediaLocation),
      required: true,
      index: true,
      default: MediaLocation.CLOUDINARY,
    },
    is_public: {
      type: Boolean,
      default: false,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    toObject: {
      virtuals: true,
    },
    toJSON: {
      virtuals: true,
    },
  },
);

const Media = model<IMedia, IMediaModel>("Media", MediaSchema);

export default Media;
