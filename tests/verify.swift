import AppKit
import Photos
import AVFoundation
import ImageIO

// Check a matching pair without importing it into a Photos library.
let jpg=URL(fileURLWithPath:CommandLine.arguments[1]), mov=URL(fileURLWithPath:CommandLine.arguments[2])
let source=CGImageSourceCreateWithURL(jpg as CFURL,nil)!
let props=CGImageSourceCopyPropertiesAtIndex(source,0,nil)! as NSDictionary
let asset=AVURLAsset(url:mov)
let video=asset.tracks(withMediaType:.video)[0]
let id=asset.metadata(forFormat:.quickTimeMetadata).first(where:{$0.identifier == .quickTimeMetadataContentIdentifier})?.stringValue
precondition(id != nil && (props[kCGImagePropertyMakerAppleDictionary] as? NSDictionary)?["17"] as? String == id)
let reader=try AVAssetReader(asset:asset)
let out=AVAssetReaderTrackOutput(track:asset.tracks(withMediaType:.metadata)[0],outputSettings:nil)
reader.add(out)
let adapter=AVAssetReaderOutputMetadataAdaptor(assetReaderTrackOutput:out)
precondition(reader.startReading())
let group=adapter.nextTimedMetadataGroup()!
precondition(abs(group.timeRange.start.seconds-asset.duration.seconds+0.5)<0.001)
precondition(group.items.first?.identifier?.rawValue=="mdta/com.apple.quicktime.still-image-time")
PHLivePhoto.request(withResourceFileURLs:[jpg,mov],placeholderImage:nil,targetSize:video.naturalSize,contentMode:.aspectFit){ live,info in
 if (info[PHLivePhotoInfoIsDegradedKey] as? Bool) == true{return}
 guard let live,live.size==video.naturalSize else {print(info);exit(1)}
 let types=PHAssetResource.assetResources(for:live).map{$0.type}
 guard types.contains(.photo),types.contains(.pairedVideo) else{exit(1)}
 print("PHLivePhoto verified",live.size,video.nominalFrameRate,asset.duration.seconds,group.timeRange.start.seconds);exit(0)
}
DispatchQueue.main.asyncAfter(deadline:.now()+15){exit(2)}
RunLoop.main.run()
