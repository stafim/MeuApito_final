import { useState, useRef } from "react";
import { Camera } from "lucide-react";
import type { FieldType } from "@shared/schema";

interface CameraPosition {
  id?: string;
  tempId?: string;
  name: string;
  positionX: string;
  positionY: string;
}

interface FieldDiagramProps {
  fieldType: FieldType;
  cameras: CameraPosition[];
  onCameraClick?: (camera: CameraPosition) => void;
  selectedCameraId?: string | null;
  onPositionSelect?: (x: number, y: number) => void;
  isEditing?: boolean;
  className?: string;
  pendingPosition?: { x: number; y: number } | null;
}

export function FieldDiagram({
  fieldType,
  cameras,
  onCameraClick,
  selectedCameraId,
  onPositionSelect,
  isEditing = false,
  className = "",
  pendingPosition = null,
}: FieldDiagramProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverPosition, setHoverPosition] = useState<{ x: number; y: number } | null>(null);

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!isEditing || !onPositionSelect || !svgRef.current) return;

    const rect = svgRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    
    onPositionSelect(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!isEditing || !svgRef.current) return;

    const rect = svgRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    
    setHoverPosition({ x, y });
  };

  const handleMouseLeave = () => {
    setHoverPosition(null);
  };

  const renderFieldLines = () => {
    switch (fieldType) {
      case "futebol":
      case "futsal":
        return (
          <>
            <rect x="2" y="2" width="96" height="96" fill="none" stroke="white" strokeWidth="0.5" />
            <line x1="50" y1="2" x2="50" y2="98" stroke="white" strokeWidth="0.5" />
            <circle cx="50" cy="50" r="12" fill="none" stroke="white" strokeWidth="0.5" />
            <circle cx="50" cy="50" r="0.8" fill="white" />
            <rect x="2" y="30" width="12" height="40" fill="none" stroke="white" strokeWidth="0.5" />
            <rect x="86" y="30" width="12" height="40" fill="none" stroke="white" strokeWidth="0.5" />
            <rect x="2" y="38" width="5" height="24" fill="none" stroke="white" strokeWidth="0.5" />
            <rect x="93" y="38" width="5" height="24" fill="none" stroke="white" strokeWidth="0.5" />
            <path d="M 14 40 A 8 8 0 0 1 14 60" fill="none" stroke="white" strokeWidth="0.5" />
            <path d="M 86 40 A 8 8 0 0 0 86 60" fill="none" stroke="white" strokeWidth="0.5" />
            <circle cx="12" cy="50" r="0.6" fill="white" />
            <circle cx="88" cy="50" r="0.6" fill="white" />
            <path d="M 2 2 Q 6 2 6 6" fill="none" stroke="white" strokeWidth="0.5" />
            <path d="M 98 2 Q 94 2 94 6" fill="none" stroke="white" strokeWidth="0.5" />
            <path d="M 2 98 Q 6 98 6 94" fill="none" stroke="white" strokeWidth="0.5" />
            <path d="M 98 98 Q 94 98 94 94" fill="none" stroke="white" strokeWidth="0.5" />
          </>
        );
      
      case "volei":
      case "beach_tennis":
        return (
          <>
            <rect x="5" y="5" width="90" height="90" fill="none" stroke="white" strokeWidth="0.5" />
            <line x1="5" y1="50" x2="95" y2="50" stroke="white" strokeWidth="1" strokeDasharray="2,1" />
            <line x1="5" y1="20" x2="95" y2="20" stroke="white" strokeWidth="0.3" strokeDasharray="1,2" />
            <line x1="5" y1="80" x2="95" y2="80" stroke="white" strokeWidth="0.3" strokeDasharray="1,2" />
          </>
        );
      
      case "basquete":
        return (
          <>
            <rect x="5" y="5" width="90" height="90" fill="none" stroke="white" strokeWidth="0.5" />
            <line x1="50" y1="5" x2="50" y2="95" stroke="white" strokeWidth="0.5" />
            <circle cx="50" cy="50" r="10" fill="none" stroke="white" strokeWidth="0.5" />
            <circle cx="50" cy="50" r="1" fill="white" />
            <rect x="5" y="35" width="15" height="30" fill="none" stroke="white" strokeWidth="0.5" />
            <rect x="80" y="35" width="15" height="30" fill="none" stroke="white" strokeWidth="0.5" />
            <circle cx="12" cy="50" r="8" fill="none" stroke="white" strokeWidth="0.5" />
            <circle cx="88" cy="50" r="8" fill="none" stroke="white" strokeWidth="0.5" />
            <path d="M 5 30 Q 25 30 25 50 Q 25 70 5 70" fill="none" stroke="white" strokeWidth="0.5" />
            <path d="M 95 30 Q 75 30 75 50 Q 75 70 95 70" fill="none" stroke="white" strokeWidth="0.5" />
          </>
        );
      
      case "tenis":
      case "padel":
        return (
          <>
            <rect x="5" y="5" width="90" height="90" fill="none" stroke="white" strokeWidth="0.5" />
            <line x1="5" y1="50" x2="95" y2="50" stroke="white" strokeWidth="0.8" />
            <rect x="15" y="20" width="70" height="60" fill="none" stroke="white" strokeWidth="0.5" />
            <line x1="50" y1="20" x2="50" y2="80" stroke="white" strokeWidth="0.5" />
            <line x1="15" y1="35" x2="85" y2="35" stroke="white" strokeWidth="0.3" />
            <line x1="15" y1="65" x2="85" y2="65" stroke="white" strokeWidth="0.3" />
          </>
        );
      
      case "squash":
        return (
          <>
            <rect x="10" y="5" width="80" height="90" fill="none" stroke="white" strokeWidth="0.5" />
            <line x1="10" y1="35" x2="90" y2="35" stroke="white" strokeWidth="0.5" />
            <line x1="50" y1="35" x2="50" y2="95" stroke="white" strokeWidth="0.5" />
            <rect x="35" y="75" width="30" height="20" fill="none" stroke="white" strokeWidth="0.5" />
          </>
        );
      
      default:
        return (
          <>
            <rect x="5" y="5" width="90" height="90" fill="none" stroke="white" strokeWidth="0.5" />
            <line x1="50" y1="5" x2="50" y2="95" stroke="white" strokeWidth="0.5" strokeDasharray="2,2" />
            <line x1="5" y1="50" x2="95" y2="50" stroke="white" strokeWidth="0.5" strokeDasharray="2,2" />
          </>
        );
    }
  };

  const getFieldColor = () => {
    switch (fieldType) {
      case "futebol":
      case "futsal":
        return "#2d5a27";
      case "volei":
      case "beach_tennis":
        return "#d4a574";
      case "basquete":
        return "#c4702b";
      case "tenis":
        return "#1a5c3a";
      case "padel":
        return "#2563eb";
      case "squash":
        return "#8b4513";
      default:
        return "#4a5568";
    }
  };

  return (
    <div className={`relative ${className}`}>
      <svg
        ref={svgRef}
        viewBox="0 0 100 100"
        className={`w-full aspect-square rounded-lg shadow-inner ${isEditing ? "cursor-crosshair" : ""}`}
        style={{ backgroundColor: getFieldColor() }}
        onClick={handleClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        {renderFieldLines()}

        {cameras.map((camera) => {
          const x = parseFloat(camera.positionX) || 50;
          const y = parseFloat(camera.positionY) || 50;
          const isSelected = selectedCameraId === (camera.id || camera.tempId);

          return (
            <g
              key={camera.id || camera.tempId}
              transform={`translate(${x}, ${y})`}
              onClick={(e) => {
                e.stopPropagation();
                onCameraClick?.(camera);
              }}
              className="cursor-pointer"
            >
              <circle
                r="4"
                fill={isSelected ? "#fbbf24" : "#3b82f6"}
                stroke="white"
                strokeWidth="0.8"
                className="transition-all"
              />
              <circle r="2" fill="white" opacity="0.9" />
              <text
                y="8"
                textAnchor="middle"
                fill="white"
                fontSize="3"
                fontWeight="bold"
                className="select-none drop-shadow-md"
              >
                {camera.name}
              </text>
            </g>
          );
        })}

        {pendingPosition && (
          <g transform={`translate(${pendingPosition.x}, ${pendingPosition.y})`} className="pointer-events-none">
            <circle
              r="4"
              fill="rgba(34, 197, 94, 0.6)"
              stroke="#22c55e"
              strokeWidth="1"
              strokeDasharray="2,1"
            />
            <circle r="1.5" fill="white" opacity="0.8" />
            <text
              y="8"
              textAnchor="middle"
              fill="white"
              fontSize="2.5"
              fontWeight="bold"
              className="select-none"
            >
              Nova
            </text>
          </g>
        )}

        {isEditing && hoverPosition && (
          <circle
            cx={hoverPosition.x}
            cy={hoverPosition.y}
            r="3"
            fill="rgba(251, 191, 36, 0.5)"
            stroke="#fbbf24"
            strokeWidth="0.5"
            strokeDasharray="1,1"
            className="pointer-events-none"
          />
        )}
      </svg>

      {isEditing && (
        <p className="text-xs text-muted-foreground text-center mt-2">
          Clique no campo para posicionar a câmera
        </p>
      )}
    </div>
  );
}
