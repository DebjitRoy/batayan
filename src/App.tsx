import { useEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Box, CssBaseline } from '@mui/material';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import SectionPage from './pages/SectionPage';
import PostPage from './pages/PostPage';
import LatestPostRedirect from './pages/LatestPostRedirect';
import SearchIndex from './pages/SearchIndex';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import AdminPage from './pages/AdminPage';
import ContactsPage from './pages/ContactsPage';
import ShareDialog from './components/ShareDialog';
import { PostDetailSkeleton } from './components/SkeletonLoaders';
import CreatePostPage from './pages/CreatePostPage';
import { posts as initialPosts } from './data/posts';
import { Post } from './types';
import { CreatePostInput, deletePost, fetchPost, fetchPosts, getWorkerData, loginAuthor, registerAuthor, updatePost, updatePostStatus, createPost, CreatePostResponse } from './services/postsApi';
import { extractWorkerText } from './utils/workerResults';

function App() {
  const [posts, setPosts] = useState<Post[]>(initialPosts);
  const [sharePost, setSharePost] = useState<Post | null>(null);
  const [isLoadingPosts, setIsLoadingPosts] = useState(true);

  const [activeSummaryJobId, setActiveSummaryJobId] = useState<string | null>(null);
  const [summaryPostId, setSummaryPostId] = useState<string | null>(null);

  const [generatedSummary, setGeneratedSummary] = useState<string | null>(null);
  const [summaryPending, setSummaryPending] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [postsError, setPostsError] = useState<string | null>(null);
  const [fontSize, setFontSize] = useState(16);
  const [colorMode, setColorMode] = useState<'dark' | 'light'>('light');
  const [user, setUser] = useState<{ name: string; token: string } | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();

  const sections = useMemo(
    () => Array.from(new Set(posts.map((post) => post.section))),
    [posts]
  );

  const [editingPostFromApi, setEditingPostFromApi] = useState<Post | undefined>(undefined);
  const editingPostId = useMemo(() => new URLSearchParams(location.search).get('edit'), [location.search]);
  const editingPost = editingPostFromApi?.id === editingPostId ? editingPostFromApi : undefined;
  const [editFailed, setEditFailed] = useState(false);

  useEffect(() => {
    let isMounted = true;

    setEditFailed(false);
    setEditingPostFromApi(undefined);
    if (!editingPostId || !user) return;

    fetchPost(editingPostId, user.token)
      .then((post) => {
        if (isMounted) {
          setEditingPostFromApi(post);
        }
      })
      .catch(() => {
        if (isMounted) {
          setEditFailed(true);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [editingPostId, user]);

  const handleLogin = async (email: string, password: string) => {
    const response = await loginAuthor(email, password);
    if (!response.token) {
      throw new Error('Login failed');
    }
    setUser({ name: response.user.name || response.user.email, token: response.token });
    setTimeout(() => {
      navigate('/admin');
    }, 500);
  };
  const handleRegister = async (email: string, password: string) => {
    const response = await registerAuthor(email, password);
    if (!response.token) {
      throw new Error('Registration failed');
    }
    setUser({ name: response.user.name || response.user.email, token: response.token });
    setTimeout(() => {
      navigate('/admin');
    }, 500);
  };

  const handleSavePost = async (newPost: CreatePostInput) => {
    if (!user) return;

    setGeneratedSummary(null);
    setSummaryError(null);
    setSummaryPostId(null);
    
    try {
      let response: CreatePostResponse;
      
      if (editingPost) {
        response = await updatePost(editingPost.id, newPost, user.token);
        setEditingPostFromApi(response.post);
        setPosts((current) => current.map((post) => (post.id === response.post.id ? response.post : post)));
      } else {
        response = await createPost(newPost, user.token);
      }
      
      if (response.post.status === 'published' && editingPost?.status !== 'published') {
        setSharePost(response.post);
      }
      if (newPost.gist?.trim()) {
        setActiveSummaryJobId(null);

        setSummaryPending(false);

        navigate('/admin', { replace: true });
        return;
      }

      // Auto-start polling for AI results
      if (response.summaryJobId) {
        setSummaryPostId(response.post.id);
        setActiveSummaryJobId(response.summaryJobId);
        setSummaryPending(true);
      }

      
      // Navigate to edit page to show suggestions as they come in
      const postId = response.post.id;
      navigate(`/create?edit=${postId}`);
    } catch (error) {
      console.error('Error saving post:', error);
      throw error;
    }
  };

  useEffect(() => {
    if (!activeSummaryJobId || !user) return;
    let cancelled = false;
    let timer: number;
    const poll = async () => {
      try {
        const worker = await getWorkerData(activeSummaryJobId, user.token);
        if (cancelled) return;
        if (worker.status === 'completed') {
          setGeneratedSummary(extractWorkerText(worker));
          setSummaryError(null);
        } else if (worker.status === 'failed') {
          setSummaryError(worker.error || 'সারাংশ তৈরিতে ব্যর্থ হয়েছে।');
        } else {
          timer = window.setTimeout(poll, 2000);
          return;
        }
      } catch {
        if (cancelled) return;
        setSummaryError('সার্ভারে জব স্ট্যাটাস পাওয়া যায়নি। পরে চেষ্টা করুন।');
      }
      setSummaryPending(false);
      setActiveSummaryJobId(null);
    };
    void poll();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeSummaryJobId, user]);

  const handleDelete = async (id: string) => {
    if (user) {
      await deletePost(id, user.token);
    }
    setPosts((current) => current.filter((post) => post.id !== id));
  };

  const handleUpdateStatus = async (postId: string, status: string) => {
    if (!user) return;

    const updatedPost = await updatePostStatus(postId, status, user.token);
    if (updatedPost.status === 'published') setSharePost(updatedPost);
    setPosts((current) => {
      const existing = current.find((post) => post.id === updatedPost.id);
      if (!existing) {
        return updatedPost.status === 'published' ? [updatedPost, ...current] : current;
      }

      if (updatedPost.status !== 'published') {
        return current.filter((post) => post.id !== updatedPost.id);
      }

      return current.map((post) => (post.id === updatedPost.id ? updatedPost : post));
    });
  };

  useEffect(() => {
    document.documentElement.style.fontSize = `${fontSize}px`;
  }, [fontSize]);

  useEffect(() => {
    document.documentElement.dataset.theme = colorMode;
  }, [colorMode]);

  useEffect(() => {
    let isMounted = true;

    fetchPosts()
      .then((apiPosts) => {
        if (!isMounted) return;
        setPosts(apiPosts);
        setPostsError(null);
      })
      .catch(() => {
        if (!isMounted) return;
        setPostsError('লাইভ পোস্ট লোড করা যায়নি। সাময়িকভাবে নমুনা ডেটা দেখানো হচ্ছে।');
      })
      .finally(() => {
        if (!isMounted) return;
        setIsLoadingPosts(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'var(--batayan-bg)', color: 'var(--batayan-text)', transition: 'background-color 0.28s ease, color 0.28s ease' }}>
      <CssBaseline />
      <Layout
        user={user}
        onLogout={() => { setUser(null); setSharePost(null); }}
        fontSize={fontSize}
        onFontSizeChange={setFontSize}
        colorMode={colorMode}
        onColorModeToggle={() => setColorMode((mode) => (mode === 'dark' ? 'light' : 'dark'))}
      >
        {postsError && (
          <Alert severity="warning" sx={{ mb: 3 }}>
            {postsError}
          </Alert>
        )}
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, clipPath: 'inset(0 48% 0 48%)' }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, clipPath: 'inset(0 0% 0 0%)' }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, clipPath: 'inset(0 8% 0 8%)' }}
            transition={{ duration: prefersReducedMotion ? 0.18 : 0.42, ease: [0.22, 1, 0.36, 1] }}
            style={{ overflow: location.pathname === '/create' ? 'clip' : 'hidden', transformOrigin: 'center' }}
          >
            <Routes>
              <Route path="/" element={<HomePage posts={posts} sections={sections} isLoading={isLoadingPosts} />} />
              <Route
                path="/section/:sectionId"
                element={<SectionPage posts={posts} fontSize={fontSize} isLoadingPosts={isLoadingPosts} />}
              />
              <Route path="/post/latest" element={<LatestPostRedirect />} />
              <Route
                path="/post/:postId"
                element={<PostPage posts={posts} fontSize={fontSize} isLoadingPosts={isLoadingPosts} userToken={user?.token} />}
              />
              <Route path="/index" element={<SearchIndex posts={posts} isLoadingPosts={isLoadingPosts} />} />
              <Route path="/login" element={<LoginPage onLogin={handleLogin} />} />
              {/* <Route path="/register" element={<RegisterPage onRegister={handleRegister} />} /> */}
              <Route path="/register" element={<Navigate to="/login" replace />} />
              <Route
                path="/admin"
                element={user ? <AdminPage onShare={setSharePost} onDelete={handleDelete} onStatusChange={handleUpdateStatus} userToken={user.token} /> : <Navigate to="/login" replace />}
              />
              <Route
                path="/create"
                element={user ? editingPostId && !editingPost ? (
                  editFailed ? <Alert severity="error">পোস্ট লোড করা যায়নি।</Alert> : <PostDetailSkeleton />
                ) :
                <CreatePostPage 
                  onCreate={handleSavePost} 
                  editingPost={editingPost} 
                  generatedSummary={editingPostId === summaryPostId ? generatedSummary : null}
                  summaryPending={editingPostId === summaryPostId && summaryPending}
                  summaryError={editingPostId === summaryPostId ? summaryError : null}
                  userToken={user.token}
                  clearSummary={() => { setGeneratedSummary(null); setSummaryError(null); }} /> : <Navigate to="/login" replace />}
              />
              <Route path="/admin/contacts" element={user ? <ContactsPage token={user.token} /> : <Navigate to="/login" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </Layout>
      {user && sharePost && <ShareDialog key={sharePost.id} token={user.token} authorName={user.name}
        post={sharePost.id === summaryPostId && !sharePost.summary && generatedSummary
          ? { ...sharePost, summary: generatedSummary } : sharePost}
        close={() => setSharePost(null)} />}
    </Box>
  );
}

export default App;
