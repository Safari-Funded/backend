import { QueryFilter } from "mongoose";
import { IMedia } from "./models";
import Media from "./models/media.model";

export class MediaService {
  async getMedia(filter: QueryFilter<IMedia>): Promise<IMedia | null> {
    return Media.findOne(filter);
  }
}
export default new MediaService();
