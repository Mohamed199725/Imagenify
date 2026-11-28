"use client"

import { download, getFastTransformationUrl, getImageSize } from '@/lib/utils'
import Image from 'next/image'
import React, { useEffect, useState } from 'react'

const TRANSFORMATION_POLL_INTERVAL_MS = 500
const TRANSFORMATION_TIMEOUT_MS = 60_000

const TransformationPreview = ({
  url,
  width,
  height,
  alt,
  isTransforming,
  setIsTransforming,
  onTransformationError,
}: {
  url: string
  width: number
  height: number
  alt: string
  isTransforming: boolean
  setIsTransforming?: React.Dispatch<React.SetStateAction<boolean>>
  onTransformationError?: (error: string | null) => void
}) => {
  const [previewSrc, setPreviewSrc] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    let objectUrl: string | null = null
    const timeoutId = setTimeout(
      () => controller.abort(),
      TRANSFORMATION_TIMEOUT_MS
    )

    const loadPreview = async () => {
      try {
        while (active) {
          const response = await fetch(url, {
            signal: controller.signal,
            cache: "no-store",
          })

          if (response.status === 423) {
            void response.body?.cancel().catch(() => undefined)
            await new Promise((resolve) =>
              setTimeout(resolve, TRANSFORMATION_POLL_INTERVAL_MS)
            )
            continue
          }

          if (!response.ok) {
            throw new Error(
              response.headers.get("x-cld-error") ||
                `Cloudinary returned HTTP ${response.status}.`
            )
          }

          const imageBlob = await response.blob()

          if (!active) return

          objectUrl = URL.createObjectURL(imageBlob)
          setPreviewSrc(objectUrl)
          return
        }
      } catch (loadError) {
        if (!active) return

        const message = controller.signal.aborted
          ? "The transformation took too long. Try again or adjust the settings."
          : loadError instanceof Error
            ? loadError.message
            : "Unable to load the transformed image."

        setError(message)
        setIsLoading(false)
        setIsTransforming?.(false)
        onTransformationError?.(message)
      } finally {
        clearTimeout(timeoutId)
      }
    }

    void loadPreview()

    return () => {
      active = false
      controller.abort()
      clearTimeout(timeoutId)
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url, attempt, setIsTransforming, onTransformationError])

  const retryTransformation = () => {
    setError(null)
    setPreviewSrc(null)
    setIsLoading(true)
    setIsTransforming?.(true)
    onTransformationError?.(null)
    setAttempt((currentAttempt) => currentAttempt + 1)
  }

  return (
    <>
      {previewSrc && (
        <Image
          src={previewSrc}
          alt={alt}
          width={width}
          height={height}
          unoptimized
          className="transformed-image"
          onLoad={() => {
            setIsLoading(false)
            setIsTransforming?.(false)
          }}
          onError={() => {
            const message = "Unable to display the transformed image."
            setError(message)
            setIsLoading(false)
            setIsTransforming?.(false)
            onTransformationError?.(message)
          }}
        />
      )}

      {(isLoading || isTransforming || error) && (
        <div className="transforming-loader">
          {error ? (
            <>
              <p className="text-white/80">{error}</p>
              <button
                type="button"
                className="text-white underline"
                onClick={retryTransformation}
              >
                Try again
              </button>
            </>
          ) : (
            <>
              <Image
                src="/assets/icons/spinner.svg"
                width={50}
                height={50}
                alt="spinner"
              />
              <p className="text-white/80">Generating preview...</p>
            </>
          )}
        </div>
      )}
    </>
  )
}

const TransformedImage = ({
  image,
  type,
  title,
  transformationConfig,
  isTransforming,
  setIsTransforming,
  onTransformationError,
  hasDownload = false,
}: TransformedImageProps) => {
  const width = getImageSize(type, image, "width")
  const height = getImageSize(type, image, "height")
  const transformationUrl = image?.publicId && transformationConfig
    ? getFastTransformationUrl({
        width,
        height,
        src: image.publicId,
        ...transformationConfig,
      })
    : null

  const downloadHandler = (e: React.MouseEvent<HTMLButtonElement, MouseEvent>) => {
    e.preventDefault();

    if (transformationUrl) download(transformationUrl, title)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex-between">
        <h3 className="h3-bold text-dark-600">
          Transformed
        </h3>

        {hasDownload && (
          <button 
            className="download-btn" 
            onClick={downloadHandler}
          >
            <Image 
              src="/assets/icons/download.svg"
              alt="Download"
              width={24}
              height={24}
              className="pb-[6px]"
            />
          </button>
        )}
      </div>

      {transformationUrl ? (
        <div className="relative">
          <TransformationPreview
            key={transformationUrl}
            url={transformationUrl}
            width={width}
            height={height}
            alt={image.title || "Transformed image"}
            isTransforming={isTransforming}
            setIsTransforming={setIsTransforming}
            onTransformationError={onTransformationError}
          />
        </div>
      ): (
        <div className="transformed-placeholder">
          Transformed Image
        </div>
      )}
    </div>
  )
}

export default TransformedImage