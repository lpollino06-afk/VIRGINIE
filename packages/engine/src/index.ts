// Point d'entrée du moteur de règles (bibliothèque pure : aucun accès disque ni réseau).
export * from './model.js';
export * from './dates.js';
export * from './values.js';
export * from './normalize.js';
export * from './needs.js';
export * from './refs.js';
export * from './helpers.js';
export {
  buildContext,
  histToRow,
  actKey,
  type Antecedent,
  type HistAct,
  type Row,
  type RunParams,
  type RuleContext,
} from './context.js';
export * from './registry.js';
export * from './run.js';
export * from './history.js';
export * from './verify.js';
export * from './demo.js';
export * from './antecedents.js';
