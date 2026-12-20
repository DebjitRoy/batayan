export type SectionType = 'text' | 'image' | 'video';

export interface ContentSection {
  id: string;
  type: SectionType;
  content: string;
  caption?: string;
}

export interface CommentItem {
  id: string;
  createdAt?: string;
  author: string;
  date: string;
  text: string;
  title?: string;
  likes: number;
  reply?: string;
}

export interface SeriesPost{
  postId: string;
  title: string;
  part: number;
}

export interface Series{
  seriesId: string;
  title: string;
  totalParts: number;
  part: number;
  posts: SeriesPost[];
}

export interface Post {
  id: string;
  title: string;
  summary: string;
  heroImage: string;
  photographer?: string;
  addedDate: string;
  postedDate: string;
  section: string;
  type: string;
  status?: string;
  series?: Series;
  tags: string[];
  sections: ContentSection[];
  editorSections?: {
    id: string;
    header: string;
    body: string;
    image?: string;
    imagePreview?: string;
    imageCaption?: string;
    videoLink?: string;
    videoCaption?: string;
  }[];
  comments: CommentItem[];
}

export type WorkerJobType = 'grammarCheck' | 'grammerCheck' | 'summary';
export type WorkerJobStatus = 'pending' | 'completed' | 'failed';

export interface WorkerJob {
  id: string;
  jobType: WorkerJobType;
  status:WorkerJobStatus;
  error?: string;
  data: any;
  result?: any;
  updatedAt: string;
  createdAt: string;
}
