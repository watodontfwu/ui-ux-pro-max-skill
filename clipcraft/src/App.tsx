import { useEffect, useState } from 'react';
import { Landing } from './landing/Landing';
import { Studio } from './studio/Studio';
import { useProject } from './useProject';

const inStudio = () => window.location.hash === '#studio';

export function App() {
  const [studio, setStudio] = useState(inStudio);
  const [project, update] = useProject();

  useEffect(() => {
    const onHash = () => {
      setStudio(inStudio());
      if (inStudio()) window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return studio ? <Studio project={project} update={update} /> : <Landing update={update} />;
}
