import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, TextField, Typography } from '@mui/material';
import { Contact, contactsApi, matches, useContacts } from '../services/contacts';
import SectionBodyInput from '../components/SectionBodyInput';

function ContactName({ initialName = '' }: { initialName?: string }) {
  const [name, setName] = useState(initialName);
  return <SectionBodyInput label="নাম" name="name" rows={1} required maxLength={100}
    value={name} onChange={setName} />;
}

export default function ContactsPage({ token }: { token: string }) {
  const { list, error, reload } = useContacts(token);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Contact>();
  const [removing, setRemoving] = useState<Contact>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const visible = list?.items.filter(c => matches(c, search)) ?? [];

  function close() {
    setEditing(undefined);
    setRemoving(undefined);
    setFailure('');
  }

  async function save(data: FormData | null) {
    setBusy(true);
    try {
      if (data) {
        const phone = String(data.get('phone')).replace(/[ ()-]/g, '');
        const name = String(data.get('name')).trim();
        if (!name || !/^\+[1-9]\d{6,14}$/.test(phone)) {
          setFailure('নাম ও দেশের কোডসহ নম্বর দিন। যেমন +91 98765 43210');
          return;
        }
        await contactsApi(token, editing ? 'PUT' : 'POST', { name, phone, previousPhone: editing?.phone });
      } else {
        await contactsApi(token, 'DELETE', { phone: removing?.phone });
      }
      close();
      reload();
    } catch (reason) {
      setFailure((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const fields = (
    <Stack spacing={2} component="form" key={editing?.id ?? list?.items.length}
      onSubmit={e => { e.preventDefault(); void save(new FormData(e.currentTarget)); }}>
      <ContactName initialName={editing?.name} />
      <TextField name="phone" label="WhatsApp নম্বর" type="tel" defaultValue={editing?.phone ?? '+91'}
        required helperText="দেশের কোডসহ লিখুন। যেমন +91 98765 43210" />
      {failure && <Alert severity="error">{failure}</Alert>}
      <Stack direction="row" spacing={1}>
        <Button type="submit" variant="contained" disabled={busy}>{editing ? 'সংরক্ষণ করুন' : 'যোগ করুন'}</Button>
        {editing && <Button disabled={busy} onClick={close}>বাতিল</Button>}
      </Stack>
    </Stack>
  );

  return <Stack spacing={3}>
    <Box><Button component={Link} to="/admin">অ্যাডমিন প্যানেলে ফিরুন</Button></Box>
    <Typography variant="h4">আমার পরিচিতি</Typography>
    <Typography>এই তালিকা শুধু আপনিই দেখতে পাবেন। যাঁরা লেখা পেতে সম্মতি দিয়েছেন, তাঁদের যোগ করুন।</Typography>
    {error ? <Alert severity="error" action={<Button onClick={reload}>আবার চেষ্টা করুন</Button>}>{error}</Alert>
      : !list ? <CircularProgress /> : (
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(280px, 1fr) 2fr' }, gap: 3, alignItems: 'start' }}>
        <Paper sx={{ p: 3 }}>
          <Typography variant="h6" gutterBottom>নতুন পরিচিতি</Typography>
          {!editing && !removing && fields}
        </Paper>
        <Stack spacing={1.5}>
          <TextField label="নাম বা নম্বর খুঁজুন" value={search} onChange={e => setSearch(e.target.value)} />
          {!visible.length && <Typography>{list.items.length ? 'কাউকে পাওয়া যায়নি।' : 'এখনও কেউ তালিকায় নেই।'}</Typography>}
          {visible.map(c => <Paper key={c.id} sx={{ p: 2, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
            <Box sx={{ flex: 1, overflowWrap: 'anywhere' }}>
              <Typography fontWeight={600}>{c.name}</Typography><Typography color="text.secondary">{c.phone}</Typography>
            </Box>
            <Button onClick={() => { close(); setEditing(c); }}>সম্পাদনা</Button>
            <Button color="error" onClick={() => { close(); setRemoving(c); }}>মুছুন</Button>
          </Paper>)}
        </Stack>
      </Box>)}
    <Dialog open={!!editing || !!removing} onClose={busy ? undefined : close} fullWidth maxWidth="xs">
      <DialogTitle>{editing ? 'পরিচিতি সম্পাদনা' : 'তালিকা থেকে সরাবেন?'}</DialogTitle>
      <DialogContent sx={{ pt: '12px !important' }}>
        {editing ? fields : <>{removing?.name} {removing?.phone}{failure && <Alert severity="error">{failure}</Alert>}</>}
      </DialogContent>
      {removing && <DialogActions>
        <Button disabled={busy} onClick={close}>বাতিল</Button>
        <Button disabled={busy} color="error" onClick={() => save(null)}>সরান</Button>
      </DialogActions>}
    </Dialog>
  </Stack>;
}
