import { ApiError } from '../services/postErrors';
import DraftPreview from '../components/DraftPreview';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  LinearProgress,
  Box,
  Button,
  TextField,
  Typography,
  Paper,
  Stack,
  IconButton,
  Select,
  MenuItem,
  Checkbox,
  FormControl,
  InputLabel,
  FormControlLabel,
  Accordion,
  AccordionSummary,
  AccordionDetails
} from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { postSaveMessage } from '../services/postErrors';
import { mapPost, postByteSize, POST_BYTE_LIMIT, CreatePostInput, SeriesItem, checkGrammerForSections, createSummary, getWorkerData, fetchSeriesList, normalizePostType } from '../services/postsApi';
import SpellcheckIcon from '@mui/icons-material/Spellcheck';
import { extractGrammarSuggestions, extractWorkerText } from '../utils/workerResults';
import { Post } from '../types';
import SectionBodyInput from '../components/SectionBodyInput';

async function waitForWorker(jobId: string, token: string, isCurrent: () => boolean) {
  for (let attempt = 0; attempt < 60 && isCurrent(); attempt++) {
    const job = await getWorkerData(jobId, token);
    if (!isCurrent() || job.status === 'failed') return;
    if (job.status === 'completed') return job;
    await new Promise(resolve => window.setTimeout(resolve, 2000));
  }
}

function SectionCheck({ id, text, token, onResult }: {
  id: string;
  text: string;
  token: string;
  onResult: (suggestion?: SectionState['grammarSuggestion']) => void;
}) {
  const [state, setState] = useState<'idle' | 'checking' | 'clean' | 'failed'>('idle');
  const request = useRef(0);
  useEffect(() => {
    setState('idle');
    return () => { request.current++; };
  }, [id, text, token]);

  const check = async () => {
    const current = ++request.current;
    setState('checking');
    onResult();
    try {
      const jobId = await checkGrammerForSections([{ id, text }], token);
      const job = await waitForWorker(jobId, token, () => current === request.current);
      if (job) {
        const suggestions = extractGrammarSuggestions(job);
        const match = suggestions.find(item => item.sectionId === id);
        if (!suggestions.length || match?.suggestion.trim()) {
          onResult(match);
          setState(match ? 'idle' : 'clean');
          return;
        }
      }
    } catch {
      // Allow another check without losing the author's text.
    }
    if (current === request.current) setState('failed');
  };

  return (
    <Box aria-live="polite">
      <Button type="button" startIcon={<SpellcheckIcon />} disabled={!text.trim() || text.length > AI_SECTION_LIMIT || state === 'checking'} onClick={check}>
        {state === 'checking' ? 'পরীক্ষা চলছে…' : 'বানান ও ব্যাকরণ পরীক্ষা'}
      </Button>
      {state === 'clean' && <Alert severity="success">কোনো সংশোধনের প্রয়োজন নেই।</Alert>}
      {state === 'failed' && <Alert severity="error">পরীক্ষা করা যায়নি। আবার চেষ্টা করুন।</Alert>}
    </Box>
  );
}

interface CreatePostPageProps {
  onCreate: (post: CreatePostInput) => Promise<void>;
  editingPost?: Post;
  generatedSummary?: string | null;
  summaryPending?: boolean;
  summaryError?: string | null;
  userToken: string;
  clearSummary?: () => void;
}

interface SectionState {
  id: string;
  header: string;
  body: string;
  imageFile: File | null;
  image?: string;
  imagePreview?: string;
  imageCaption?: string;
  videoLink?: string;
  videoCaption?: string;
  grammarSuggestion?: { suggestion: string; reason: string };
  grammarOriginalBody?: string;
  grammarAccepted?: boolean;
}

const TITLE_MAX_LENGTH = 100;
const SUMMARY_MAX_LENGTH = 500;
const AI_SECTION_LIMIT = 2000;
const IMAGE_MAX_SIZE_BYTES = 300 * 1024;
const IMAGE_MAX_SIZE_LABEL = '300KB';

const buildSectionsState = (post?: Post): SectionState[] => {
  if (!post) {
    return [{ id: `sec-${Date.now()}`, header: '', body: '', imageFile: null }];
  }

  if (post.editorSections) {
    return post.editorSections.length
      ? post.editorSections.map(section => ({ ...section, imageFile: null }))
      : [{ id: 'sec-empty', header: '', body: '', imageFile: null }];
  }
  const sections: SectionState[] = [];

  for (let index = 0; index < post.sections.length; index += 1) {
    const section = post.sections[index];
    const sectionId = section.id || `sec-${Date.now()}-${index}`;
    if (section.type === 'text') {
      sections.push({
        id: sectionId,
        header: '',
        body: section.content,
        imageFile: null
      });
    } else if (section.type === 'image') {
      sections.push({
        id: sectionId,
        header: '',
        body: '',
        imageFile: null,
        imagePreview: section.content,
        imageCaption: section.caption
      });
    } else if (section.type === 'video') {
      sections.push({
        id: sectionId,
        header: '',
        body: '',
        imageFile: null,
        videoLink: section.content,
        videoCaption: section.caption
      });
    }
  }

  return sections.length
    ? sections
    : [{ id: `sec-${Date.now()}`, header: '', body: '', imageFile: null }];
};

export default function CreatePostPage({ onCreate, editingPost, generatedSummary, summaryPending, summaryError, userToken, clearSummary }: CreatePostPageProps) {
  const isEditMode = Boolean(editingPost);
  const [title, setTitle] = useState(editingPost?.title ?? '');
  const [additionalInfo, setAdditionalInfo] = useState(editingPost?.photographer ?? '');
  const [summary, setSummary] = useState(editingPost?.summary ?? '');
  const [summarySuggestion, setSummarySuggestion] = useState<string | null>(generatedSummary ?? null);
  const summaryRequest = useRef(0);
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<'size' | 'failed' | null>(null);
  const [summaryAccepted, setSummaryAccepted] = useState(false);
  const [summaryOriginalBody, setSummaryOriginalBody] = useState(editingPost?.summary ?? '');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [heroImage, setHeroImage] = useState(editingPost?.heroImage ?? '');
  const [heroFile, setHeroFile] = useState<File | null>(null);
  const [heroImageError, setHeroImageError] = useState('');
  const [sectionImageErrors, setSectionImageErrors] = useState<Record<string, string>>({});
  const [searchBy, setSearchBy] = useState(editingPost?.tags?.join(', ') ?? '');
  const [status, setStatus] = useState(editingPost?.status ?? 'draft');
  const [postType, setPostType] = useState(normalizePostType(editingPost?.type ?? editingPost?.section) ?? 'travel');
  const [postedDate, setPostedDate] = useState(editingPost?.postedDate ?? new Date().toISOString().slice(0, 10));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const [seriesEnabled, setSeriesEnabled] = useState(Boolean(editingPost?.series));
  const [seriesMode, setSeriesMode] = useState<'existing' | 'new'>(editingPost?.series ? 'existing' : 'new');
  const [seriesOptions, setSeriesOptions] = useState<SeriesItem[]>([]);
  const [selectedSeriesId, setSelectedSeriesId] = useState(editingPost?.series?.seriesId ?? '');
  const [seriesPart, setSeriesPart] = useState(editingPost?.series?.part ?? 1);
  const [newSeriesTitle, setNewSeriesTitle] = useState(editingPost?.series?.title ?? '');
  const [newSeriesDescription, setNewSeriesDescription] = useState('');
  const [newSeriesType, setNewSeriesType] = useState(normalizePostType(editingPost?.type ?? editingPost?.section) ?? 'travel');
  const [newSeriesTags, setNewSeriesTags] = useState(editingPost?.tags?.join(', ') ?? '');

  const [sectionsState, setSectionsState] = useState(buildSectionsState(editingPost));
  const [expandedSection, setExpandedSection] = useState<string | false>(sectionsState?.[0]?.id ?? false);



  useEffect(() => {
    if (!editingPost) {
      setSeriesEnabled(false);
      setSeriesMode('new');
      setSelectedSeriesId('');
      setSeriesPart(1);
      setNewSeriesTitle('');
      setNewSeriesDescription('');
      setNewSeriesType(normalizePostType(postType) ?? 'travel');
      setNewSeriesTags('');
      setSearchBy('');
      setStatus('draft');
      return;
    }

    setTitle(editingPost.title);
    setAdditionalInfo(editingPost.photographer ?? '');
    setSummary(editingPost.summary);
    setHeroImage(editingPost.heroImage);
    setHeroFile(null);
    setPostType(normalizePostType(editingPost.type ?? editingPost.section) ?? 'travel');
    setPostedDate(editingPost.postedDate);
    setSectionsState(buildSectionsState(editingPost));
    setSeriesEnabled(Boolean(editingPost.series));
    setSeriesMode(editingPost.series ? 'existing' : 'new');
    setSelectedSeriesId(editingPost.series?.seriesId ?? '');
    setSeriesPart(editingPost.series?.part ?? 1);
    setNewSeriesTitle(editingPost.series?.title ?? '');
    setNewSeriesDescription('');
    setNewSeriesType(normalizePostType(editingPost.type ?? editingPost.section) ?? 'travel');
    setNewSeriesTags(editingPost.tags?.join(', ') ?? '');
    setSearchBy(editingPost.tags?.join(', ') ?? '');
    setStatus(editingPost.status ?? 'draft');
    setExpandedSection((editingPost.sections && editingPost.sections[0]) ? buildSectionsState(editingPost)[0]?.id ?? false : false);
  }, [editingPost]);

  useEffect(() => {
    fetchSeriesList(userToken)
      .then((items) => setSeriesOptions(items))
      .catch(() => setSeriesOptions([]));
  }, [userToken]);

  useEffect(() => {
    if (!editingPost?.series || seriesMode !== 'existing' || selectedSeriesId) {
      return;
    }

    const matchedSeries = seriesOptions.find(
      (series) => series.title.trim().toLowerCase() === editingPost.series?.title.trim().toLowerCase()
    );

    if (matchedSeries) {
      setSelectedSeriesId(matchedSeries.id);
    }
  }, [editingPost, seriesMode, selectedSeriesId, seriesOptions]);

  useEffect(() => {
    if (seriesMode !== 'existing' || !selectedSeriesId) {
      return;
    }

    const selectedSeries = seriesOptions.find((series) => series.id === selectedSeriesId);
    if (!selectedSeries) {
      return;
    }

    const editingSameSeries = editingPost?.series?.seriesId === selectedSeriesId
      || (!!editingPost?.series && selectedSeries.title.trim().toLowerCase() === editingPost.series.title.trim().toLowerCase());
    setSeriesPart(editingSameSeries ? editingPost?.series?.part ?? 1 : selectedSeries.totalParts + 1);
  }, [seriesMode, selectedSeriesId, seriesOptions, editingPost]);

  useEffect(() => {
    if (!sectionsState.length) {
      setExpandedSection(false);
      return;
    }

    if (expandedSection === false) return;
    const found = sectionsState.find((s) => s.id === expandedSection);
    if (!found) {
      setExpandedSection(sectionsState[0].id);
    }
  }, [sectionsState]);

  const longSections = sectionsState.flatMap((section, index) => section.body.length > AI_SECTION_LIMIT ? [index + 1] : []);
  const summaryRequired = isEditMode || longSections.length > 0;
  const missingSummary = summaryRequired && !summary.trim();
  const isSeriesValid = !seriesEnabled || (seriesMode === 'existing' ? Boolean(selectedSeriesId) : Boolean(newSeriesTitle.trim() && newSeriesDescription.trim()));


  const summaryContent = sectionsState
    .map(section => [section.header, section.body].filter(part => part.trim()).join('\n'))
    .filter(Boolean).join('\n\n').trim();

  useEffect(() => {
    setGenerating(false);
    setGenerationError(null);
    setSummarySuggestion(null);
    setSummaryAccepted(false);
    return () => { summaryRequest.current++; };
  }, [summaryContent, editingPost?.id, userToken]);

  const generateSummary = async () => {
    const current = ++summaryRequest.current;
    const isCurrent = () => current === summaryRequest.current;
    clearSummary?.();
    setGenerating(true);
    setGenerationError(null);
    setSummarySuggestion(null);
    setSummaryAccepted(false);
    try {
      const jobId = await createSummary(summaryContent, userToken);
      const job = await waitForWorker(jobId, userToken, isCurrent);
      if (!isCurrent()) return;
      const suggestion = extractWorkerText(job)?.trim();
      if (!suggestion || suggestion.length > SUMMARY_MAX_LENGTH) {
        setGenerationError('failed');
      } else {
        setSummarySuggestion(suggestion);
      }
    } catch (error) {
      if (isCurrent()) setGenerationError(error instanceof ApiError && error.status === 413 ? 'size' : 'failed');
    } finally {
      if (isCurrent()) setGenerating(false);
    }
  };

  const handleUndoSummarySuggestion = () => {
    setSummary(summaryOriginalBody);
    setSummaryAccepted(false);
  };

  const handleAcceptSummarySuggestion = () => {
    if (!summarySuggestion) {
      return;
    }

    setSummaryOriginalBody(summary);
    setSummary(summarySuggestion);
    setSummaryAccepted(true);
  };

  const handleAcceptGrammarSuggestion = (sectionId: string) => {
    setSectionsState((current) =>
      current.map((section) => {
        if (section.id !== sectionId || !section.grammarSuggestion) {
          return section;
        }

        return {
          ...section,
          body: section.grammarSuggestion.suggestion,
          grammarOriginalBody: section.grammarOriginalBody ?? section.body,
          grammarAccepted: true
        };
      })
    );
  };

  const handleUndoGrammarSuggestion = (sectionId: string) => {
    setSectionsState((current) =>
      current.map((section) => {
        if (section.id !== sectionId || !section.grammarAccepted || section.grammarOriginalBody === undefined) {
          return section;
        }

        return {
          ...section,
          body: section.grammarOriginalBody,
          grammarAccepted: false
        };
      })
    );
  };

  useEffect(() => {
    if (!generatedSummary) {
      return;
    }

    setSummary(current => current || generatedSummary);
    setSummarySuggestion(generatedSummary);
    setSummaryAccepted(false);
  }, [generatedSummary]);

  const newPost: CreatePostInput = {
    title,
    postType,
    gist: summary,
    heroImageFile: heroFile ?? undefined,
    status,
    searchBy: Array.from(
      new Set([
        postType,
        title,
        ...searchBy
          .split(',')
          .map((term) => term.trim())
          .filter(Boolean)
      ])
    ),
    additionalInfo,
    content: sectionsState.map((s) => {
      let video = s.videoLink ?? '';
      if (video.includes('watch?v=')) video = video.replace('watch?v=', 'embed/');
      if (video.includes('youtu.be/')) video = video.replace('youtu.be/', 'www.youtube.com/embed/');

      return {
        header: s.header,
        content: s.body,
        imageFile: s.imageFile,
        image: s.image,
        imgDescription: s.imageCaption,
        video,
        videoDescription: s.videoCaption
      };
    })
  };

  if (seriesEnabled) {
    if (seriesMode === 'existing' && selectedSeriesId) {
      newPost.seriesId = selectedSeriesId;
      newPost.seriesPart = seriesPart;
    }

    if (seriesMode === 'new') {
      const tags = newSeriesTags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean);

      newPost.newSeries = {
        title: newSeriesTitle.trim(),
        description: newSeriesDescription.trim(),
        postType: newSeriesType,
        searchBy: tags.length ? tags : [newSeriesTitle.trim()]
      };
      newPost.seriesPart = seriesPart;
    }
  }

  const postBytes = postByteSize(newPost);
  const tooLarge = postBytes > POST_BYTE_LIMIT;
  const nearLimit = postBytes >= POST_BYTE_LIMIT * 0.8;
  const canSave = !tooLarge && !!title.trim() && !missingSummary && !!(heroFile || heroImage) && !isSubmitting && isSeriesValid;

  const submit = async () => {
    if (!canSave) return;
    if (heroImageError || Object.values(sectionImageErrors).some(Boolean)) {
      setSubmitError('ছবির আকার ও ফাইল পরীক্ষা করে চিহ্নিত সমস্যাগুলো ঠিক করুন।');
      return;
    }
    setIsSubmitting(true);
    setSubmitError('');
    try {
      await onCreate(newPost);
    } catch (error) {
      setSubmitError(postSaveMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const addSectionAt = (index: number) => {
    const newSec = { id: `sec-${Date.now()}`, header: '', body: '', imageFile: null } as any;
    setSectionsState((s) => {
      const next = [...s];
      next.splice(index, 0, newSec);
      return next;
    });
    setExpandedSection(newSec.id);
  };

  const addSection = () => addSectionAt(sectionsState.length);

  const removeSection = (id: string) => {
    setSectionsState((s) => s.filter((x) => x.id !== id));
    setSectionImageErrors((errors) => {
      const nextErrors = { ...errors };
      delete nextErrors[id];
      return nextErrors;
    });
  };

  const validateImageFile = (file: File) => {
    if (file.size > IMAGE_MAX_SIZE_BYTES) {
      return `Image must be ${IMAGE_MAX_SIZE_LABEL} or smaller.`;
    }

    return '';
  };

  const removeSectionImage = (id: string) => {
    setSectionImageErrors(errors => ({ ...errors, [id]: '' }));
    setSectionsState(current => current.map(sec => sec.id === id
      ? { ...sec, image: '', imageFile: null, imagePreview: undefined, imageCaption: '' }
      : sec));
  };

  const handleSectionFile = (file: File, id: string) => {
    const error = validateImageFile(file);
    if (error) {
      setSectionImageErrors((errors) => ({ ...errors, [id]: error }));
      return;
    }

    setSectionImageErrors((errors) => ({ ...errors, [id]: '' }));
    setSectionsState(current => current.map(sec => sec.id === id ? { ...sec, imageFile: file } : sec));
    const reader = new FileReader();
    reader.onload = () => {
      setSectionsState(current => current.map(sec => sec.id === id && sec.imageFile === file
        ? { ...sec, imagePreview: String(reader.result) } : sec));
    };
    reader.readAsDataURL(file);
  };

  const handleHeroFile = (file: File) => {
    const error = validateImageFile(file);
    if (error) {
      setHeroImageError(error);
      setHeroFile(null);
      setHeroImage('');
      return;
    }

    setHeroImageError('');
    setHeroFile(file);
    const reader = new FileReader();
    reader.onload = () => setHeroImage(String(reader.result));
    reader.readAsDataURL(file);
  };

  const postCategories = { travel: 'ভ্রমণিকা', books: 'মনের আনন্দ', miscl: 'টুকিটাকি', guest: 'অতিথির কলম' } as const;

  return (
    <Paper sx={{ p: 4, mx: 'auto' }} elevation={3}>
      {previewOpen && (
        <DraftPreview onClose={() => setPreviewOpen(false)} post={{
          ...mapPost({
            ...newPost,
            _id: editingPost?.id ?? 'preview',
            createdAt: postedDate,
            series: seriesEnabled ? {
              title: newPost.newSeries?.title ?? seriesOptions.find(item => item.id === selectedSeriesId)?.title ?? editingPost?.series?.title,
              part: seriesPart
            } : undefined,
            content: newPost.content.map((section, index) => ({
              ...section,
              _id: sectionsState[index].id,
              image: sectionsState[index].imagePreview || section.image
            }))
          }),
          heroImage
        }} />
      )}
      <Typography variant="h4" gutterBottom>
        {isEditMode ? 'পোস্ট সম্পাদনা করুন' : 'নতুন পোস্ট তৈরি করুন'}
      </Typography>

      <Stack spacing={3}>
        <Box sx={{ position: 'sticky', top: { xs: 56, sm: 64 }, zIndex: 2, bgcolor: 'background.paper', py: 1 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap">
            {status === 'draft' && (
              <Button size="small" startIcon={<VisibilityOutlined />} onClick={() => setPreviewOpen(true)}>প্রিভিউ</Button>
            )}
            <Typography variant="body2">পোস্টের আকার</Typography>
            <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
              {(postBytes / 1024).toFixed(2)} / {POST_BYTE_LIMIT / 1024} KiB
            </Typography>
          </Stack>
          <LinearProgress variant="determinate" aria-label="পোস্টের আকার" sx={{ mt: 0.5 }}
            value={Math.min(100, postBytes * 100 / POST_BYTE_LIMIT)}
            color={tooLarge ? 'error' : nearLimit ? 'warning' : 'primary'} />
          {nearLimit && <Alert severity={tooLarge ? 'error' : 'warning'} sx={{ mt: 1, py: 0 }}>
            {tooLarge
              ? <>সীমা ছাড়িয়েছে। সংরক্ষণ করতে অন্তত {(postBytes - POST_BYTE_LIMIT).toLocaleString('bn-BD')} বাইট কমান। কিছু লেখা আলাদা পোস্টে সরিয়ে নিন।</>
              : <>পোস্টের আকার সীমার কাছাকাছি। আর {(POST_BYTE_LIMIT - postBytes).toLocaleString('bn-BD')} বাইট বাকি। প্রয়োজনে পরের অংশ আলাদা পোস্টে লিখুন।</>}
          </Alert>}
        </Box>
        {summaryError && <Alert severity="error">{summaryError}</Alert>}

        <SectionBodyInput label="শিরোনাম" rows={1} maxLength={TITLE_MAX_LENGTH} value={title} onChange={setTitle} />

        <TextField
          label="অতিরিক্ত তথ্য (ঐচ্ছিক)"
          name="additionalInfo"
          placeholder="লেখা ও ছবি – যূথিকা রায়"
          value={additionalInfo}
          onChange={(event) => setAdditionalInfo(event.target.value)}
          fullWidth
        />

        <Select label="বিভাগ" value={postType} onChange={(event) => setPostType(event.target.value)} fullWidth>
          {Object.entries(postCategories).map(([key, value]) => (
            <MenuItem key={key} value={key}>
              {value}
            </MenuItem>
          ))}
        </Select>

        <TextField
          label="সন্ধান শব্দবন্ধ"
          value={searchBy}
          placeholder="কমা দিয়ে আলাদা করে লিখুন (যেমনঃ himalata, arunachal, arunachal pradesh)"
          onChange={(event) => setSearchBy(event.target.value)}
          inputProps={{ maxLength: SUMMARY_MAX_LENGTH }}
          multiline
          rows={1}
          fullWidth
        />

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <FormControlLabel
            control={<Checkbox checked={seriesEnabled} onChange={(event) => setSeriesEnabled(event.target.checked)} />}
            label="এই পোস্ট সিরিজের অংশ"
          />

          <FormControl size="small" sx={{ minWidth: 160 }}>
            <InputLabel id="post-status-label">Status</InputLabel>
            <Select labelId="post-status-label" label="Status" value={status} onChange={(event) => setStatus(event.target.value as string)}>
              {['draft', 'published', 'archived'].map((option) => (
                <MenuItem key={option} value={option}>
                  {option}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>

        {seriesEnabled && (
          <Paper sx={{ p: 2, border: '1px solid rgba(0,0,0,0.12)', bgcolor: 'background.default' }}>
            <Typography variant="subtitle1" sx={{ mb: 1 }}>
              সিরিজ নির্বাচন করুন
            </Typography>

            <Select value={seriesMode} onChange={(event) => setSeriesMode(event.target.value as 'existing' | 'new')} fullWidth sx={{ mb: 2 }}>
              <MenuItem value="existing">Existing series</MenuItem>
              <MenuItem value="new">New series</MenuItem>
            </Select>

            {seriesMode === 'existing' ? (
              <Box>
                <Select value={selectedSeriesId} onChange={(event) => setSelectedSeriesId(event.target.value)} fullWidth displayEmpty>
                  <MenuItem value="">Select series</MenuItem>
                  {seriesOptions.map((series) => (
                    <MenuItem key={series.id} value={series.id}>
                      {series.title}
                    </MenuItem>
                  ))}
                </Select>

                <TextField
                  label="Series part number"
                  type="number"
                  value={seriesPart}
                  onChange={(event) => setSeriesPart(Math.max(1, Number(event.target.value)))}
                  inputProps={{ min: 1 }}
                  fullWidth
                  sx={{ mt: 2 }}
                  helperText="Existing series defaults to last part + 1"
                />
              </Box>
            ) : (
              <Stack spacing={2}>
                <TextField label="Series title" value={newSeriesTitle} onChange={(event) => setNewSeriesTitle(event.target.value)} fullWidth />
                <TextField label="Series description" value={newSeriesDescription} onChange={(event) => setNewSeriesDescription(event.target.value)} multiline rows={2} fullWidth />
                <Select value={newSeriesType} onChange={(event) => setNewSeriesType(event.target.value)} fullWidth>
                  {Object.entries(postCategories).map(([key, value]) => (
                    <MenuItem key={key} value={key}>
                      {value}
                    </MenuItem>
                  ))}
                </Select>
                <TextField label="Search tags (comma separated)" value={newSeriesTags} onChange={(event) => setNewSeriesTags(event.target.value)} fullWidth />
                <TextField label="Series part number" type="number" value={seriesPart} onChange={(event) => setSeriesPart(Math.max(1, Number(event.target.value)))} inputProps={{ min: 1 }} fullWidth />
              </Stack>
            )}
          </Paper>
        )}

        <Box>
          <Typography sx={{ mb: 1 }}>হিরো ইমেজ (ব্রাউজ বা ড্র্যাগ-অ্যান্ড-ড্রপ)</Typography>
          <Box
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer?.files?.[0];
              if (f) handleHeroFile(f);
            }}
            sx={{ border: '1px dashed rgba(0,0,0,0.12)', p: 2, borderRadius: 2 }}
          >
            <input
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              id="hero-file-input"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  handleHeroFile(e.target.files[0]);
                  e.target.value = '';
                }
              }}
            />
            <label htmlFor="hero-file-input">
              <Button component="span">Choose file</Button>
            </label>
            <Typography variant="caption" sx={{ display: 'block', mt: 1, color: heroImageError ? 'error.main' : 'var(--batayan-muted)' }}>
              {heroImageError || `Maximum image size: ${IMAGE_MAX_SIZE_LABEL}`}
            </Typography>
            {heroImage && (
              <Box sx={{ mt: 2 }}>
                <img src={heroImage} alt="hero preview" style={{ width: '100%', borderRadius: 8 }} />
              </Box>
            )}
          </Box>
        </Box>

        <TextField label="প্রকাশের তারিখ" type="date" value={postedDate} onChange={(event) => setPostedDate(event.target.value)} InputLabelProps={{ shrink: true }} fullWidth />

        <Box>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6">বিভাগ/সেকশন যোগ করুন</Typography>
            <Button onClick={addSection}>নতুন সেকশন</Button>
          </Box>

          <Stack spacing={2}>
            {sectionsState.map((sec, idx) => (
              <Accordion key={sec.id} defaultExpanded={true} onChange={(_, expanded) => setExpandedSection(expanded ? sec.id : false)}>
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                    <Typography variant="subtitle1">{ `Section ${idx + 1}`}</Typography>
                    <Box>
                      <Button size="small" onClick={(e) => { e.stopPropagation(); addSectionAt(idx); }}>Add before</Button>
                      <Button size="small" onClick={(e) => { e.stopPropagation(); addSectionAt(idx + 1); }}>Add after</Button>
                      <IconButton size="small" onClick={(e) => { e.stopPropagation(); removeSection(sec.id); }} aria-label="delete">
                        <DeleteIcon />
                      </IconButton>
                    </Box>
                  </Box>
                </AccordionSummary>
                <AccordionDetails>
                  <Paper sx={{ p: 2 }} elevation={0}>
                    <SectionBodyInput label="Section header" rows={1} maxLength={150} value={sec.header}
                      onChange={header => setSectionsState(current => current.map(x => x.id === sec.id ? { ...x, header } : x))} />
                    <SectionBodyInput
                      value={sec.body}
                      onChange={body => setSectionsState(current => current.map(x => x.id === sec.id ? {
                        ...x, body, grammarSuggestion: undefined,
                        grammarAccepted: false, grammarOriginalBody: undefined
                      } : x))}
                    />

                    {sec.body.length > AI_SECTION_LIMIT && (
                      <Alert severity="warning">
                        এই অংশে বানান ও ব্যাকরণ পরীক্ষা বন্ধ আছে। পরীক্ষার জন্য লেখাটি ২০০০ অক্ষরের মধ্যে রাখুন অথবা একাধিক অংশে ভাগ করুন।
                      </Alert>
                    )}
                    <SectionCheck
                      id={sec.id}
                      text={sec.body}
                      token={userToken}
                      onResult={suggestion => setSectionsState(current => current.map(x =>
                        x.id === sec.id && x.body === sec.body
                          ? { ...x, grammarSuggestion: suggestion, grammarOriginalBody: x.body, grammarAccepted: false }
                          : x))}
                    />
                    {sec.grammarSuggestion && (
                      <Box sx={{ mt: 2, p: 2, borderRadius: 2, border: '1px solid rgba(0,0,0,0.12)', bgcolor: 'rgba(25, 118, 210, 0.06)' }}>
                        <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>প্রস্তাবিত সংশোধন</Typography>
                        <Box sx={{ mb: 1.5 }}>
                          <Typography variant="caption" sx={{ display: 'block', fontWeight: 600, color: 'text.secondary', mb: 0.5 }}>সাজেশন</Typography>
                          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', bgcolor: 'background.paper', p: 1.25, borderRadius: 1, border: '1px solid rgba(0,0,0,0.08)' }}>
                            {sec.grammarSuggestion.suggestion}
                          </Typography>
                        </Box>
                        <Box>
                          <Typography variant="caption" sx={{ display: 'block', fontWeight: 600, color: 'text.secondary', mb: 0.5 }}>কারণ</Typography>
                          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', color: 'text.secondary' }}>
                            {sec.grammarSuggestion.reason}
                          </Typography>
                        </Box>
                        <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
                          <Button size="small" variant="contained" onClick={() => handleAcceptGrammarSuggestion(sec.id)} disabled={Boolean(sec.grammarAccepted)}>
                            Accept
                          </Button>
                          <Button size="small" variant="outlined" onClick={() => handleUndoGrammarSuggestion(sec.id)} disabled={!Boolean(sec.grammarAccepted)}>
                            Undo
                          </Button>
                        </Stack>
                      </Box>
                    )}

                    <Box sx={{ mt: 1 }}>
                      <Typography sx={{ mb: 1 }}>Section Image (optional: browse or drop)</Typography>
                      <Box
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const f = e.dataTransfer?.files?.[0];
                          if (f) handleSectionFile(f, sec.id);
                        }}
                        sx={{ border: '1px dashed rgba(0,0,0,0.12)', p: 1, borderRadius: 1 }}
                      >
                        <input type="file" accept="image/*" style={{ display: 'none' }} id={`sec-file-${sec.id}`} onChange={(e) => {
                          if (e.target.files?.[0]) {
                            handleSectionFile(e.target.files[0], sec.id);
                            e.target.value = '';
                          }
                        }} />
                        <label htmlFor={`sec-file-${sec.id}`}>
                          <Button component="span">Choose image</Button>
                        </label>
                        {(sec.imagePreview || sec.imageFile || sectionImageErrors[sec.id]) && (
                          <Button type="button" color="error" startIcon={<DeleteIcon />} onClick={() => removeSectionImage(sec.id)}>
                            {sec.imagePreview || sec.imageFile ? 'Remove image' : 'Clear error'}
                          </Button>
                        )}
                        <Typography variant="caption" sx={{ display: 'block', mt: 1, color: sectionImageErrors[sec.id] ? 'error.main' : 'var(--batayan-muted)' }}>
                          {sectionImageErrors[sec.id] || `Maximum image size: ${IMAGE_MAX_SIZE_LABEL}`}
                        </Typography>
                        {sec.imagePreview && (
                          <Box sx={{ mt: 1 }}>
                            <img src={sec.imagePreview} alt="section preview" style={{ width: '100%', borderRadius: 6 }} />
                            <TextField label="Image description" value={sec.imageCaption || ''} onChange={(e) => setSectionsState((s) => s.map((x) => (x.id === sec.id ? { ...x, imageCaption: e.target.value } : x)))} fullWidth sx={{ mt: 1 }} />
                          </Box>
                        )}
                      </Box>
                    </Box>

                    <TextField label="YouTube link (optional)" value={sec.videoLink || ''} onChange={(e) => setSectionsState((s) => s.map((x) => (x.id === sec.id ? { ...x, videoLink: e.target.value } : x)))} fullWidth sx={{ mt: 1 }} />
                    <TextField label="YouTube description" value={sec.videoCaption || ''} onChange={(e) => setSectionsState((s) => s.map((x) => (x.id === sec.id ? { ...x, videoCaption: e.target.value } : x)))} fullWidth sx={{ mt: 1 }} />
                  </Paper>
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>
                    <Button size="small" onClick={(e) => { e.stopPropagation(); addSectionAt(idx + 1); }} startIcon={<AddIcon />}>
                      Add section
                    </Button>
                  </Box>
                </AccordionDetails>
              </Accordion>
            ))}
          </Stack>

          
          <Box>
            {longSections.length > 0 && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                ২০০০ অক্ষর ছাড়িয়েছে যে অংশগুলো: {longSections.join(', ')}। স্বয়ংক্রিয় সারাংশ তৈরি বন্ধ আছে। নিজে সারাংশ লিখুন অথবা এই সুবিধা পেতে প্রতিটি অংশ ২০০০ অক্ষরের মধ্যে রাখুন।
              </Alert>
            )}
            <SectionBodyInput label="সারাংশ" required={summaryRequired} value={summary} rows={5}
              maxLength={SUMMARY_MAX_LENGTH} onChange={text => { setSummary(text); setSummaryAccepted(false); }} />
            {isEditMode && (
              <Stack spacing={1} alignItems="flex-start" sx={{ mt: 1 }}>
                <Button type="button" variant="outlined" startIcon={<AutoAwesomeIcon />} onClick={generateSummary}
                  disabled={generating || summaryPending || isSubmitting || !!longSections.length || !summaryContent || summaryContent.length > 50000}>
                  {generating ? 'সারাংশ তৈরি হচ্ছে…' : 'সারাংশ তৈরি করুন'}
                </Button>
                {summaryContent.length > 50000 && <Alert severity="warning">সারাংশ তৈরির জন্য সব অংশ মিলিয়ে ৫০,০০০ অক্ষরের মধ্যে রাখুন।</Alert>}
                {generationError && <Alert severity="error">{generationError === 'size' ? 'সারাংশ তৈরির অনুরোধটি আকারসীমা ছাড়িয়েছে (413)। মূল লেখা না কমিয়ে নিজেই সারাংশ লিখে সংরক্ষণ করুন।' : 'সারাংশ তৈরি করা যায়নি। আবার চেষ্টা করুন।'}</Alert>}
              </Stack>
            )}
            {!longSections.length && summarySuggestion && (
              <Box sx={{ mt: 1.5, p: 2, borderRadius: 2, border: '1px solid rgba(0,0,0,0.12)', bgcolor: 'rgba(25, 118, 210, 0.06)' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1 }}>
                  <AutoAwesomeIcon color="primary" fontSize="small" />
                  <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                    AI সারাংশ প্রস্তাব
                  </Typography>
                </Box>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', bgcolor: 'background.paper', p: 1.25, borderRadius: 1, border: '1px solid rgba(0,0,0,0.08)' }}>
                  {summarySuggestion}
                </Typography>
                <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
                  <Button size="small" variant="contained" onClick={handleAcceptSummarySuggestion} disabled={!summarySuggestion || summaryAccepted}>
                    Accept
                  </Button>
                  <Button size="small" variant="outlined" onClick={handleUndoSummarySuggestion} disabled={!summarySuggestion || !summaryAccepted}>
                    Undo
                  </Button>
                </Stack>
              </Box>
            )}
          </Box>
        

        </Box>

        {submitError && <Alert severity="error" onClose={() => setSubmitError('')}>{submitError}</Alert>}
        <Button variant="contained" onClick={submit} disabled={!canSave}>
          {isEditMode ? 'পরিবর্তন সংরক্ষণ করুন' : 'পোস্ট তৈরি করুন'}
        </Button>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 1.5, alignItems: 'center' }}>
          {summaryPending && (
            <Typography variant="body2" sx={{ color: 'info.main', display: 'flex', alignItems: 'center', gap: 1 }}>
              <AutoAwesomeIcon fontSize="small" sx={{ animation: 'spin 2s linear infinite', '@keyframes spin': { from: { transform: 'rotate(0deg)' }, to: { transform: 'rotate(360deg)' } } }} />
              AI আপনার পোস্ট প্রক্রিয়া করছে...
            </Typography>
          )}
        </Box>

      </Stack>
    </Paper>
  );
}
