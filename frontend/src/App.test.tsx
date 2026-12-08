import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from './App';

describe('App', () => {
  it('renders the QuizArena setup screen', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Project setup is ready.' })).toBeInTheDocument();
    expect(screen.getByText('QuizArena')).toBeInTheDocument();
  });
});
