import { useEffect, useState } from 'react';

export interface Contact {
  id: string;
  name: string;
  phone: string;
}
export interface ContactList {
  ownerId: string;
  items: Contact[];
}

export async function contactsApi<T>(token: string, method: string, data?: object): Promise<T> {
  const response = await fetch((import.meta.env.VITE_API_BASE_URL ?? '/api') + '/contacts', {
    method, cache: 'no-store',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!response.ok) throw new Error(response.status === 409
    ? 'নম্বরটি তালিকায় আছে অথবা পরিচিতির তথ্য বদলেছে। তালিকা আবার দেখুন।'
    : 'পরিচিতির তথ্য পাওয়া বা সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
  return response.json();
}

export function useContacts(token: string) {
  const [list, setList] = useState<ContactList>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setError('');
    setList(undefined);
    contactsApi<ContactList>(token, 'GET').then(result => {
      if (active) setList(result);
    }).catch(reason => {
      if (active) setError(reason.message);
    });
    return () => { active = false; };
  }, [token, retry]);
  return { list, error, reload: () => setRetry(n => n + 1) };
}

export function matches(contact: Contact, search: string) {
  const query = search.trim().toLowerCase();
  return contact.name.toLowerCase().includes(query) || contact.phone.includes(query.replace(/[ ()-]/g, ''));
}
