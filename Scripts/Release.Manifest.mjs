export const PublishedManifestText = (Manifest) => {
  const { scripts: _Scripts, devDependencies: _DevDependencies, ...Published } = Manifest;
  return `${JSON.stringify(Published, null, 2)}\n`;
};
