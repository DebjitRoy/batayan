import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, LinearProgress, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import SectionBodyInput from './SectionBodyInput';
import { Contact, ContactList, matches, useContacts } from '../services/contacts';
import { Post } from '../types';

const limit = 20;
const defaultTemplate = '{userName}, বাতায়নে প্রকাশিত হল নতুন {category} —\n\n*{title}*\n\n{summary}\n\nসম্পূর্ণ লেখাটি পড়ুন — {link}';
const categories: Record<string, string> = {
  travel: 'ভ্রমণকাহিনি', books: 'বই ও সিনেমা নিয়ে লেখা', miscl: 'প্রবন্ধ', guest: 'অতিথির লেখা', gallery: 'ছবির অ্যালবাম'
};

export function personalize(template: string, post: Post, name: string, authorName: string) {
  const fields: Record<string, string> = {
    userName: name, authorName, category: categories[post.type.toLowerCase()] ?? 'লেখা',
    title: post.title, summary: post.summary, link: window.location.origin + '/post/' + post.id
  };
  return template.replace(/\{(\w+)\}/g, (match, key) => Object.prototype.hasOwnProperty.call(fields, key) ? fields[key] : match);
}

interface Props { token: string; post: Post; authorName: string; close: () => void }

export default function ShareDialog(props: Props) {
  const { list, error, reload } = useContacts(props.token);
  const [mode, setMode] = useState('individual');
  const [draft, setDraft] = useState<string>();
  const broadcast = draft ?? personalize(defaultTemplate, props.post, 'প্রিয় পাঠকবন্ধুরা', props.authorName);
  return <Dialog open onClose={props.close} fullWidth maxWidth="sm" scroll="paper">
    <DialogTitle sx={{ pb: 0 }}>WhatsApp-এ শেয়ার করুন</DialogTitle>
    <Tabs variant="fullWidth" value={mode} onChange={(_, value) => setMode(value)} aria-label="শেয়ারের ধরন">
      <Tab value="individual" label="আলাদা বার্তা" />
      <Tab value="broadcast" label="ব্রডকাস্ট" />
    </Tabs>
    {mode === 'broadcast' ? <Broadcast message={broadcast} onChange={setDraft} close={props.close} />
      : list?.items.length ? <Queue {...props} list={list} /> : <>
      <DialogContent>
        {error ? <Alert severity="error" action={<Button onClick={reload}>আবার চেষ্টা করুন</Button>}>{error}</Alert>
          : !list ? <CircularProgress /> : <Stack spacing={2}>
            <Typography>প্রথমে পাঠকদের তালিকায় যোগ করুন। তারপর অ্যাডমিন প্যানেলে প্রকাশিত লেখার পাশে WhatsApp বোতাম থেকে শেয়ার করুন।</Typography>
            <Button component={Link} to="/admin/contacts" onClick={props.close}>পরিচিতি যোগ করুন</Button>
          </Stack>}
      </DialogContent>
      <DialogActions><Button onClick={props.close}>বন্ধ করুন</Button></DialogActions>
    </>}
  </Dialog>;
}

function Broadcast({ message, onChange, close }: {
  message: string; onChange: (text: string) => void; close: () => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState<string>();
  const [failed, setFailed] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(message);
      setFailed(false);
    } catch {
      input.current?.select();
      setFailed(true);
    }
  }

  return <>
    <DialogContent dividers>
      <Stack spacing={2}>
        <Typography>ফোনের WhatsApp-এ ব্রডকাস্ট তালিকা খুলুন। এই বার্তাটি কপি করে সেখানে পেস্ট করুন। একবার পাঠালেই সবাই আলাদা চ্যাটে একই বার্তা পাবেন।</Typography>
        <SectionBodyInput label="ব্রডকাস্ট বার্তা" rows={7} inputRef={input} value={message}
          onChange={text => { onChange(text); setFailed(false); setCopied(undefined); }} />
        {copied === message && <Alert severity="success">বার্তা কপি হয়েছে। এখন WhatsApp-এর ব্রডকাস্ট তালিকায় পেস্ট করে পাঠান।</Alert>}
        {failed && <Alert severity="warning">স্বয়ংক্রিয়ভাবে কপি করা যায়নি। উপরের বার্তাটি নিজে কপি করুন।</Alert>}
        <Typography variant="body2" color="text.secondary">
          বাতায়নের পরিচিতি এখানে ব্যবহার হয় না। ফোনের WhatsApp-এ তালিকা তৈরি করুন। বার্তা পেতে পাঠকদের ফোনে আপনার নম্বর সেভ থাকতে হবে।
        </Typography>
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button onClick={close}>বন্ধ করুন</Button>
      <Button variant="contained" disabled={!message.trim()} onClick={copy}>বার্তা কপি করুন</Button>
    </DialogActions>
  </>;
}

type Progress = { selected: string[]; sent: string[]; opened: string[]; skipped: string[]; template: string };

function Queue({ list, post, authorName, close }: Props & { list: ContactList }) {
  const key = 'batayan:share:' + list.ownerId + ':' + post.id;
  const [search, setSearch] = useState('');
  const [running, setRunning] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [progress, setProgress] = useState<Progress>(() => {
    const initial = { selected: list.items.slice(0, limit).map(c => c.id), sent: [], opened: [], skipped: [], template: defaultTemplate };
    try {
      const saved = localStorage.getItem(key);
      if (!saved) return initial;
      const previous: Progress = JSON.parse(saved);
      const ids = new Set(list.items.map(c => c.id));
      return { ...previous, selected: previous.selected.filter(id => ids.has(id)).slice(0, limit) };
    } catch { return initial; }
  });
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(progress)); }
    catch { setStorageError(true); }
  }, [key, progress]);

  const { sent, selected, template, opened, skipped } = progress;
  const change = (patch: Partial<Progress>) => setProgress(current => ({ ...current, ...patch }));
  const recipients = list.items.filter(c => selected.includes(c.id));
  const pending = recipients.filter(c => !sent.includes(c.id) && !skipped.includes(c.id));
  const current = pending[0];
  const preview = current ?? recipients[0];
  const message = personalize(template, post, preview?.name ?? '', authorName);
  const visible = list.items.filter(c => matches(c, search));
  const completed = recipients.filter(c => sent.includes(c.id)).length;
  const batch = visible.slice(0, limit).map(c => c.id);
  const all = batch.length > 0 && batch.every(id => selected.includes(id));
  const toggleAll = () => {
    change({ selected: all ? selected.filter(id => !batch.includes(id)) : [...new Set([...selected, ...batch])].slice(0, limit) });
  };
  const toggle = (c: Contact) => change({ selected: selected.includes(c.id)
    ? selected.filter(id => id !== c.id) : [...selected, c.id] });

  return <>
    <DialogContent dividers>
      <Stack spacing={2}>
        <Typography variant="h6">{post.title}</Typography>
        <Typography variant="body2">প্রতিটি বার্তা আলাদা চ্যাটে খুলবে। WhatsApp-এ নিজে পাঠিয়ে এখানে ফিরে চিহ্নিত করুন।</Typography>
        {storageError && <Alert severity="warning">এই ব্রাউজারে অগ্রগতি সংরক্ষণ করা যাচ্ছে না।</Alert>}
        {!running && <>
          <TextField size="small" label="নাম বা নম্বর খুঁজুন" value={search} onChange={e => setSearch(e.target.value)} />
          <Stack direction="row" alignItems="center" justifyContent="space-between">
            <FormControlLabel label={visible.length > limit ? 'প্রথম ২০ জন' : 'সব নির্বাচন'} control={<Checkbox checked={all}
              disabled={!visible.length || (!all && selected.length === limit)}
              indeterminate={!all && visible.some(c => selected.includes(c.id))} onChange={toggleAll} />} />
            <Button onClick={() => change({ selected: [] })}>সব বাদ দিন</Button>
            <Typography>{selected.length}/{limit}</Typography>
          </Stack>
          <Stack sx={{ maxHeight: 220, overflow: 'auto' }}>
            {!visible.length && <Typography>কাউকে পাওয়া যায়নি।</Typography>}
            {visible.map(c => <Stack direction="row" alignItems="center" key={c.id}>
              <FormControlLabel sx={{ flex: 1, m: 0, overflowWrap: 'anywhere' }}
                control={<Checkbox checked={selected.includes(c.id)} onChange={() => toggle(c)}
                  disabled={!selected.includes(c.id) && selected.length >= limit} />}
                label={<Box>{c.name}<Typography variant="body2" color="text.secondary">{c.phone}</Typography></Box>} />
              {sent.includes(c.id) && <Button onClick={() => change({ sent: sent.filter(id => id !== c.id), opened: opened.filter(id => id !== c.id) })}>পাঠানো হয়েছে · আবার পাঠান</Button>}
              {!sent.includes(c.id) && opened.includes(c.id) && <Typography variant="caption">চ্যাট খোলা হয়েছে</Typography>}
            </Stack>)}
          </Stack>
          {list.items.length > limit && <Button onClick={() => {
            setSearch('');
            change({ selected: list.items.filter(c => !sent.includes(c.id)).slice(0, limit).map(c => c.id), skipped: [] });
          }}>যাঁদের পাঠানো হয়নি তাঁদের থেকে সর্বোচ্চ ২০ জন নিন</Button>}
          <SectionBodyInput label="বার্তা" rows={7} value={template} onChange={text => change({ template: text })} />
          <Typography variant="caption">{'{userName} · {title} · {summary} · {link} · {category} · {authorName}'}</Typography>
        </>}
        {running && <>
          <LinearProgress variant="determinate" value={100 * completed / selected.length} />
          <Typography>{completed}/{selected.length} জনকে পাঠানো হয়েছে বলে চিহ্নিত করেছেন</Typography>
          {current ? <Typography fontWeight={600}>{current.name} · {current.phone}</Typography>
            : <Alert severity="info">{completed === selected.length ? 'এই তালিকার কাজ শেষ।' : 'বাকি পাঠকদের আপাতত বাদ দিয়েছেন।'}</Alert>}
        </>}
        {preview && (!running || current) && <Box sx={{ bgcolor: 'action.hover', p: 2, borderRadius: 2 }}>
          <Typography variant="overline">বার্তার নমুনা</Typography>
          <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{message}</Typography>
        </Box>}
        {running && current && <>
          <Button variant="contained" startIcon={<WhatsAppIcon />} target="_blank" rel="noopener noreferrer"
            href={'https://wa.me/' + current.phone.slice(1) + '?text=' + encodeURIComponent(message)}
            onClick={() => { if (!opened.includes(current.id)) change({ opened: [...opened, current.id] }); }}>
            {opened.includes(current.id) ? 'আবার WhatsApp খুলুন' : 'WhatsApp খুলুন'}
          </Button>
          <Button variant="outlined" disabled={!opened.includes(current.id)}
            onClick={() => change({ sent: [...sent, current.id] })}>পাঠিয়েছি, পরের জন</Button>
          <Button onClick={() => change({ skipped: [...skipped, current.id] })}>এখন বাদ দিন</Button>
        </>}
        <Typography variant="caption">এই ব্রাউজারে বার্তা ও অগ্রগতি সংরক্ষিত থাকে। WhatsApp থেকে পাঠানোর নিশ্চয়তা পাওয়া যায় না।</Typography>
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button onClick={close}>বন্ধ করুন</Button>
      {running ? <Button onClick={() => { change({ skipped: [] }); setRunning(false); }}>তালিকায় ফিরুন</Button>
        : <Button variant="contained" disabled={!message.trim() || !selected.length || completed === selected.length}
          onClick={() => { if (!pending.length) change({ skipped: [] }); setRunning(true); }}>শুরু করুন</Button>}
    </DialogActions>
  </>;
}
