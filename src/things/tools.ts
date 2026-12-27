import type { Shelf } from './drawing.js';

export const TOOLS = {
  hammer: { parts: [
    { d: 'M-19-150H9L15-8Q-5 4-25-8', ink: 'marigold', ink2: 'poppy', pattern: 'wood', repeat: 16 },
    { d: 'M-23-65H13L17-6Q-5 6-27-6', ink: 'cornflower' },
    { d: 'M-35-194H21q47-3 71 47-34-22-71-3H-35', ink: 'petrol' },
    { d: 'M-39-186H-58v-14H-92v59h34v-15h19', ink: 'petrol' },
    { d: 'M-41-196h16v47H-41', ink: 'sky' },
  ] },
  saw: { parts: [
    { d: 'M-34-122 98-78 92-50 83-36l-6-9-9 13-6-9-9 13-7-10-8 14-8-10-7 14-8-11L8-16 0-28-7-12-15-25l-5 8-10-5', ink: 'sky' },
    { d: 'M-34-122l2 18L98-72v-6', ink: 'white' },
    { d: 'M-96-110c-8-32 26-38 42-26l34-2q-9 62 8 118L-48-4C-66 6-100-2-96-28q14-36 0-82m30 2q15 34 2 74 18 10 20-10l-2-54q-7-20-20-10', ink: 'poppy' },
    { d: 'M-34-114l10-1 1 10-10 1m1 56 10-1 1 10-10 1', ink: 'straw' },
  ] },
  spanner: { parts: [
    { d: 'M54-195 36-161l18 18 34-18q13 54-50 54L-30-35C-28-7-62 13-90-9l30-24-14-18-24 16q8-54 48-42l68-70q-4-49 36-48', ink: 'cornflower' },
    { d: 'M8-119l12 12-48 50-12-12', ink: 'sky' },
  ] },
  drill: { parts: [
    { d: 'M-52-150l-48 4v8l48 4', ink: 'aubergine' },
    { d: 'M-30-164l-26 6v32l26 6', ink: 'straw' },
    { d: 'M-34-178l108-8c24 6 26 60 6 78L70-34H16l8-72-58-2', ink: 'poppy' },
    { d: 'M-22-160l80-4v18l-80 2', ink: 'marigold' },
    { d: 'M22-100 10-96Q2-78 14-70h5M6-36H88L92 0H2', ink: 'aubergine' },
  ] },
  'paint-roller': { parts: [
    { d: 'M58-176H90v52L6-112v26H-8v-38l84-12v-28H58', ink: 'aubergine' },
    { d: 'M-20-92H18L14-4Q-1 5-16-4', ink: 'marigold' },
    { d: 'M-94-200H62v58H-94', ink: 'raspberry' },
    { d: 'M-94-152H62v24q-12 11-16-8H22q-8 25-20 4H-26q-11 61-22 2H-66q-11 26-20 4l-8-6', ink: 'raspberry' },
    { d: 'M-84-190H52v12H-84', ink: 'pink' },
  ] },
  toolbox: { parts: [
    { d: 'M-66-112l-5-67-19 3 4-24h46l6 16-22 3 6 69m92 0 4-56q-20-22 2-32l2 16H62l2-16q22 13-2 32l-4 56', ink: 'petrol' },
    { d: 'M-40-108v-32q3-22 20-20H20q18-2 20 20v32H26v-28q-1-12-12-10H-14s-12 0-12 10v28', ink: 'aubergine' },
    { d: 'M-92-74H92L88 0H-88', ink: 'poppy' },
    { d: 'M-98-112H98v42H-98', ink: 'poppy' },
    { d: 'M-98-80H98v10H-98', ink: 'beetroot' },
    { d: 'M-66-90h20v32H-66M46-90H66v32H46', ink: 'straw' },
  ] },
  ladder: { parts: [
    { d: 'M16-192l14-2L86 0H72', ink: 'beetroot' },
    { d: 'M-34-196H22l-2 12H-36m-10 28H30l1 10H-48m-6 28H36l1 10H-56m-6 28H42l1 10H-64m-6 28H48l1 10H-72', ink: 'straw' },
    { d: 'M-40-200h14L-64 0H-80M12-200H26L60 0H44', ink: 'marigold' },
  ] },
  bricks: { parts: [
    { d: 'M-20-156l62-17 10 37-62 17m-1-20q-1-7 6-10t9 6q1 7-5 10t-10-6m19-5q-1-7 6-10t10 6q1 7-6 10t-10-6m20-5q-1-7 5-10t10 6q1 7-6 10t-9-6', ink: 'raspberry' },
    { d: 'M-100-37h63V0h-63M37-37h63V0H37M-31-121H32v37H-31M3-79H66v37H3', ink: 'poppy' },
    { d: 'M-31-37H32V0H-31M-65-79H-2v37H-65', ink: 'beetroot' },
  ] },
  axe: { parts: [
    { d: 'M-47-166C-4-113 26-62 64-24L75 0c14 2 26-11 25-22-31-24-81-84-135-154', ink: 'marigold', ink2: 'poppy', pattern: 'wood', repeat: 18 },
    { d: 'M-20-175l-31 24c-18 9-36 8-47 9 7 32 27 57 56 69 2-17 8-31 21-47l28-21', ink: 'raspberry' },
    { d: 'M-100-143c7 35 26 60 59 73l4-17c-23-12-39-32-45-58', ink: 'sky' },
  ] },
} as const satisfies Shelf;
