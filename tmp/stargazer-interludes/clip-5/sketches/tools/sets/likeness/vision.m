// Read a single local portrait and print Apple's 76-point estimate.
// The source pixels are never written out. An optional window is in
// normalized image coordinates with its origin at the top left.
#import <Foundation/Foundation.h>
#import <Vision/Vision.h>
#import <CoreML/CoreML.h>

static NSDictionary *features(VNFaceObservation *face, CGSize size) {
    VNFaceLandmarks2D *map = face.landmarks;
    NSMutableDictionary *data = [NSMutableDictionary dictionary];
    NSArray *regions = @[@"faceContour", @"leftEye", @"rightEye", @"leftPupil", @"rightPupil",
                         @"leftEyebrow", @"rightEyebrow", @"medianLine", @"nose", @"noseCrest",
                         @"outerLips", @"innerLips"];
    for (NSString *name in regions) {
        VNFaceLandmarkRegion2D *region = [map valueForKey:name];
        const CGPoint *p = [region pointsInImageOfSize:size];
        if (!p) continue;
        NSMutableArray *list = [NSMutableArray array];
        for (NSUInteger i = 0; i < region.pointCount; i++)
            [list addObject:@[@(p[i].x/size.width), @(1.-p[i].y/size.height)]];
        data[name] = @{@"points": list, @"precision": region.precisionEstimatesPerPoint ?: @[]};
    }
    return @{@"width": @(size.width), @"height": @(size.height), @"regions": data,
             @"confidence": @(map.confidence), @"detection": @(face.confidence),
             @"yaw": face.yaw ?: NSNull.null, @"pitch": face.pitch ?: NSNull.null,
             @"roll": face.roll ?: NSNull.null};
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc != 2 && argc != 6) return 2;
        NSURL *url = [NSURL fileURLWithPath:[NSString stringWithUTF8String:argv[1]]];
        CGImageSourceRef input = CGImageSourceCreateWithURL((__bridge CFURLRef)url, NULL);
        if (!input) return 3;
        CGImageRef image = CGImageSourceCreateImageAtIndex(input, 0, NULL);
        CFRelease(input);
        if (!image) return 4;
        CGSize size = CGSizeMake(CGImageGetWidth(image), CGImageGetHeight(image));
        VNImageRequestHandler *handler = [[VNImageRequestHandler alloc] initWithCGImage:image options:@{}];
        CGImageRelease(image);
        VNDetectFaceLandmarksRequest *request = [VNDetectFaceLandmarksRequest new];
        if (@available(macOS 14, *)) {
            NSDictionary *devices = [request supportedComputeStageDevicesAndReturnError:NULL];
            for (VNComputeStage stage in devices)
                for (id device in devices[stage])
                    if ([device isKindOfClass:[MLCPUComputeDevice class]])
                        [request setComputeDevice:device forComputeStage:stage];
        }
        request.revision = VNDetectFaceLandmarksRequestRevision3;
        request.constellation = VNRequestFaceLandmarksConstellation76Points;
        if (argc == 6) {
            double x = atof(argv[2]), y = atof(argv[3]), w = atof(argv[4]), h = atof(argv[5]);
            request.regionOfInterest = CGRectMake(x, 1.-y-h, w, h);
        }
        NSError *error = nil;
        if (![handler performRequests:@[request] error:&error]) {
            fprintf(stderr, "%s\n", error.description.UTF8String);
            return 5;
        }
        NSMutableArray *results = [NSMutableArray array];
        for (VNFaceObservation *face in request.results)
            if (face.landmarks) [results addObject:features(face, size)];
        NSData *json = [NSJSONSerialization dataWithJSONObject:results options:0 error:&error];
        if (!json) return 6;
        fwrite(json.bytes, 1, json.length, stdout);
    }
    return 0;
}
