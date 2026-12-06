import { withCentre } from './centre';

/** Téléchargement d'un fichier fourni par le serveur local (export, sauvegarde, configuration) du centre courant. */
export function download(url: string): void {
  const a = document.createElement('a');
  a.href = withCentre(url);
  a.download = '';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Ouvre le sélecteur de fichiers du navigateur et renvoie les fichiers choisis. */
export function pickFiles(accept: string, multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.click();
  });
}
