'use client';

import Home from '@/components/blaffa/Home';
import AndroidDownloadButton from '@/components/AndroidDownloadButton';

export default function Page() {
  return <Home guest download={(link) => <AndroidDownloadButton downloadLink={link} />} />;
}
