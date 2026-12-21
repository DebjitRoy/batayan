export class ApiError extends Error {
  constructor(readonly status: number, readonly field?: string, readonly series = false) {
    super('Request failed with status ' + status);
  }
}

export class PostImageError extends Error {
  constructor(readonly status?: number) {
    super(status ? `Image upload failed (${status})` : 'Image upload failed');
  }
}

const fields: Record<string, string> = {
  title: 'শিরোনাম', postType: 'বিভাগ', gist: 'সারাংশ', header: 'অংশের শিরোনাম',
  imgDescription: 'ছবির বিবরণ', videoDescription: 'ভিডিওর বিবরণ', content: 'লেখা',
  series: 'ধারাবাহিক', part: 'পর্ব সংখ্যা', description: 'বিবরণ', searchBy: 'ট্যাগ'
};

export function validationField(path?: (string | number)[]) {
  if (!path?.length) return;
  const field = fields[path[path.length - 1]];
  if (!field) return;
  return path[0] === 'content' && typeof path[1] === 'number' ? 'অংশ ' + (path[1] + 1) + ' — ' + field : field;
}

export function postSaveMessage(error: unknown) {
  if (error instanceof PostImageError) {
    const code = error.status ? ' (' + error.status + ')' : '';
    return 'পোস্টের লেখা সংরক্ষিত হয়েছে, কিন্তু সব ছবি আপলোড হয়নি। অ্যাডমিন তালিকা থেকে পোস্টটি খুলে বাকি ছবি আবার যোগ করুন।' + code;
  }
  if (error instanceof TypeError) return 'সার্ভারের সঙ্গে যোগাযোগ করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন। আবার চেষ্টা করার আগে অন্য ট্যাবে পোস্টটি সংরক্ষিত হয়েছে কি না দেখে নিন।';
  if (!(error instanceof ApiError)) return 'পোস্ট সংরক্ষণ করা যায়নি। লেখাটি কপি করে রাখুন এবং আবার চেষ্টা করুন।';

  const prefix = error.series ? 'ধারাবাহিক তৈরি হয়নি। ' : '';
  const code = ' (' + error.status + ')';
  const messages: Record<number, string> = {
    400: (error.field ?? 'পোস্টের তথ্য') + ' পরীক্ষা করুন। প্রয়োজনীয় তথ্য ও অক্ষরসীমা ঠিক করে আবার চেষ্টা করুন।',
    401: 'লগইনের মেয়াদ শেষ হয়েছে। লেখাটি কপি করে রাখুন, তারপর আবার লগইন করুন।',
    403: 'সার্ভার অনুরোধটি আটকে দিয়েছে। লেখাটি কপি করে রাখুন। অনুমতি ও পোস্টের আকার যাচাই করুন। সমস্যা থাকলে অ্যাডমিনকে জানান।',
    404: 'পোস্ট বা ধারাবাহিকটি খুঁজে পাওয়া যায়নি। অন্য ট্যাবে অ্যাডমিন তালিকা পরীক্ষা করুন।',
    409: 'পোস্টটি অন্যত্র পরিবর্তিত হয়েছে অথবা পর্ব সংখ্যাটি ব্যবহৃত হয়েছে। লেখাটি কপি করে রাখুন এবং সর্বশেষ সংস্করণ ও পর্ব সংখ্যা যাচাই করুন।',
    413: error.series ? 'ধারাবাহিকের বিবরণ বা ট্যাগ ছোট করুন।' : 'সার্ভারের আকারসীমা ছাড়িয়েছে। লেখাটি কপি করে রাখুন। কিছু লেখা আলাদা পোস্টে সরিয়ে আবার চেষ্টা করুন।',
    429: 'অল্প সময়ে অনেক অনুরোধ পাঠানো হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।'
  };
  return prefix + (messages[error.status] ?? 'সার্ভার থেকে সংরক্ষণের নিশ্চয়তা পাওয়া যায়নি। অন্য ট্যাবে অ্যাডমিন তালিকা দেখে কিছুক্ষণ পরে আবার চেষ্টা করুন।') + code;
}
