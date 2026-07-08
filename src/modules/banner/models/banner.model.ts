import { HydratedDocument, model, Model, Schema, Types } from "mongoose";
import { ITimestamps } from "../../shared/types";
import { IManager } from "../../manager/staff/models";

export type IBanner = HydratedDocument<
  {
    created_by: Types.ObjectId | IManager;
    title: string;
    image_url: string;
    target_url?: string | null;
    display_order: number;
    is_active: boolean;
  } & ITimestamps
>;

export interface IBannerModel extends Model<IBanner> {}

const BannerSchema = new Schema<IBanner>(
  {
    created_by: {
      type: Schema.Types.ObjectId,
      ref: "Manager",
      required: true,
      index: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    image_url: {
      type: String,
      required: true,
      trim: true,
    },

    target_url: {
      type: String,
      trim: true,
      default: null,
    },

    display_order: {
      type: Number,
      default: 0,
      index: true,
    },

    is_active: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    toJSON: {
      virtuals: true,
      versionKey: false,
    },
    toObject: {
      virtuals: true,
    },
  },
);

BannerSchema.index({
  display_order: 1,
  is_active: 1,
});

const Banner = model<IBanner, IBannerModel>("Banner", BannerSchema);

export default Banner;
