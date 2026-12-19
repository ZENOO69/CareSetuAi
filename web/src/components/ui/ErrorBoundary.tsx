import * as React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from './Button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from './Card';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected rendering error occurred.',
    };
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="mx-auto my-8 max-w-lg px-4">
          <Card className="border-[var(--status-danger)]">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-[var(--status-danger)]">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                {this.props.fallbackTitle ?? 'Something went wrong'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-[var(--text-secondary)]">{this.state.message}</p>
            </CardContent>
            <CardFooter>
              <Button variant="outline" onClick={this.handleReset}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Try again
              </Button>
            </CardFooter>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
